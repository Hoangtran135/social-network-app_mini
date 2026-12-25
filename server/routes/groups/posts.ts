import { Router } from 'express';
import { PostModel } from '../../models/Post';
import { validate, createGroupPostSchema } from '../../validation';
import { postToJson, getId, Doc } from '../../format';
import { getBlockedIds } from '../../rules/privacyRules';
import { isGroupAdmin, isActiveMember, emitToGroupMembers } from '../../rules/groupRules';
import { emitToUser } from '../../socketServer';
import { pageParams } from '../../utils/pagination';
import { extractHashtags } from '../../utils/hashtags';
import { topicsFor } from '../../utils/topics';
import { buildPoll } from '../../utils/polls';
import { EMPTY_POST, isEmptyPost, POPULATE, POST_NOT_FOUND } from '../posts/helpers';
import { withGroup, requireActive, requireAdmin, notifyGroup, notifyAdmins, removePost } from './helpers';

// Bài viết trong nhóm: danh sách, đăng, ghim, xoá. Bài nhóm chỉ xem trong trang nhóm, không lẫn vào bảng tin chung.

export const groupPostsRouter = Router();

const MAX_PINNED = 3;

/**
 * Bài viết của nhóm, theo trang, kèm total = tổng số bài. Bài thông báo và bài ghim đứng đầu.
 * ?status=pending: bài chờ duyệt (quản trị viên thấy tất cả, thành viên chỉ thấy bài của mình). ?hashtag=: lọc theo hashtag.
 */
groupPostsRouter.get('/:id/posts', withGroup, async (req, res) => {
  const { group, membership } = res.locals;
  const me = req.userId;
  const wantsPending = req.query.status === 'pending';
  const isMember = isActiveMember(membership);
  if (wantsPending && !isMember) return res.status(403).json({ error: 'Bạn cần là thành viên của nhóm.' });
  if (!wantsPending && group.privacy === 'private' && !isMember) {
    return res.status(403).json({ error: 'Chỉ thành viên mới xem được bài viết của nhóm.' });
  }

  // Mọi điều kiện lọc đều nằm trong truy vấn: nếu lọc sau khi đã cắt trang thì trang sẽ bị thiếu bài
  const blockedIds = await getBlockedIds(me);
  const conditions: object[] = [
    { group: group._id, groupStatus: wantsPending ? 'pending' : 'approved' },
    { author: { $nin: [...blockedIds] } },
  ];
  if (!wantsPending) conditions.push({ hiddenBy: { $ne: me } });
  else if (!isGroupAdmin(membership)) conditions.push({ author: me });
  // ?hashtag=dulich: chỉ lấy bài có hashtag đó (bấm nút lọc ở đầu tab Bài viết)
  const hashtag = typeof req.query.hashtag === 'string' ? req.query.hashtag.replace(/^#/, '').trim().normalize('NFC').toLowerCase() : '';
  if (hashtag && !wantsPending) conditions.push({ hashtags: hashtag });

  const filter = { $and: conditions };
  const { limit, skip } = pageParams(req.query, 30);
  const [posts, total] = await Promise.all([
    PostModel.find(filter).sort({ announcement: -1, pinned: -1, createdAt: -1 }).limit(limit).skip(skip).populate(POPULATE),
    PostModel.countDocuments(filter),
  ]);
  res.json({ posts: posts.map((post: Doc) => postToJson(post, me)), total });
});

/** Đăng bài vào nhóm (thành viên). Nếu nhóm bật duyệt bài thì bài của thành viên thường phải chờ duyệt. */
groupPostsRouter.post('/:id/posts', withGroup, requireActive, validate(createGroupPostSchema), async (req, res) => {
  const { group, membership } = res.locals;
  const me = req.userId;
  if (isEmptyPost(req.body)) return res.status(400).json({ error: EMPTY_POST });
  if (req.body.announcement && !isGroupAdmin(membership)) {
    return res.status(403).json({ error: 'Chỉ quản trị viên nhóm mới đăng được bài thông báo.' });
  }

  const needsApproval = group.postApproval && membership.role === 'member';
  const post = await PostModel.create({
    ...req.body,
    author: me,
    privacy: 'only_me', // để bài không lọt ra bảng tin chung; ai được xem là do quyền riêng tư của nhóm quyết định
    group: group._id,
    groupStatus: needsApproval ? 'pending' : 'approved',
    hashtags: extractHashtags(req.body.content),
    topics: topicsFor(req.body.content, req.body.topics),
    poll: buildPoll(req.body.poll),
  });
  await post.populate(POPULATE);

  if (needsApproval) {
    await notifyAdmins(group, me, `có bài viết đang chờ duyệt trong nhóm "${group.name}".`, 'pending-posts');
  }
  const receivers = { exclude: me, adminsOnly: needsApproval, hideFromBlockedBy: me };
  await emitToGroupMembers(group.id, 'post:new', { post: postToJson(post) }, receivers);
  res.json({ post: postToJson(post, me) });
});

/** Ghim / bỏ ghim một bài (quản trị viên, tối đa 3 bài ghim). */
groupPostsRouter.post('/:id/posts/:postId/pin', withGroup, requireAdmin, async (req, res) => {
  const { group } = res.locals;
  const post = await PostModel.findOne({ _id: req.params.postId, group: group._id, groupStatus: 'approved' });
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  if (!post.pinned) {
    const pinnedCount = await PostModel.countDocuments({ group: group._id, pinned: true });
    if (pinnedCount >= MAX_PINNED) return res.status(400).json({ error: `Chỉ ghim được tối đa ${MAX_PINNED} bài trong nhóm.` });
  }

  post.pinned = !post.pinned;
  await post.save();
  await post.populate(POPULATE);
  res.json({ post: postToJson(post, req.userId) });
  const receivers = { exclude: req.userId, hideFromBlockedBy: getId(post.author) };
  await emitToGroupMembers(group.id, 'post:update', { post: postToJson(post) }, receivers);
});

/** Xoá bài trong nhóm: tác giả hoặc quản trị viên. */
groupPostsRouter.delete('/:id/posts/:postId', withGroup, async (req, res) => {
  const { group, membership } = res.locals;
  const me = req.userId;
  const post = await PostModel.findOne({ _id: req.params.postId, group: group._id });
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  const authorId = getId(post.author);
  const isAuthor = authorId === me;
  if (!isAuthor && !isGroupAdmin(membership)) return res.status(403).json({ error: 'Bạn không có quyền xoá bài viết này.' });

  const wasPending = post.groupStatus === 'pending';
  await removePost(post);
  if (!isAuthor) {
    await notifyGroup(authorId, me, group, `đã xoá bài viết của bạn khỏi nhóm "${group.name}".`);
    // Bài chờ duyệt chỉ báo cho quản trị viên (dòng dưới), nên phải báo riêng cho tác giả
    if (wasPending) emitToUser(authorId, 'post:delete', { postId: post.id });
  }
  await emitToGroupMembers(group.id, 'post:delete', { postId: post.id }, { exclude: me, adminsOnly: wasPending });
  res.json({ ok: true });
});
