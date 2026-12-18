import { Router } from 'express';
import { PostModel } from '../../models/Post';
import { CommentModel } from '../../models/Comment';
import { GroupReportModel } from '../../models/GroupReport';
import { UserModel } from '../../models/User';
import { createNotification } from '../../services/createNotification';
import { validate, createPostSchema } from '../../validation';
import { postToJson, getId } from '../../format';
import { emitToAllowedViewers, getFriendIds, isBlockedBetween } from '../../rules/privacyRules';
import { emitToGroupMembers, validTags, whoCanView } from '../../rules/groupRules';
import { extractHashtags } from '../../utils/hashtags';
import { topicsFor } from '../../utils/topics';
import { buildPoll } from '../../utils/polls';
import { EMPTY_POST, emitPostToViewers, findPostIfVisible, isEmptyPost, POPULATE, POST_NOT_FOUND } from './helpers';

// Xem một bài, đăng bài, xoá bài.

export const postManageRouter = Router();

/** Xem một bài viết. */
postManageRouter.get('/:id', async (req, res) => {
  const post = await findPostIfVisible(req.params.id, req.userId);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  res.json({ post: postToJson(post, req.userId) });
});

/** Đăng lên tường người khác: người đó phải có thật, hai bên không chặn nhau và là bạn bè. Trả về lỗi, hoặc null nếu được phép. */
async function checkWallPermission(me: string, wallOwnerId: string) {
  if (!(await UserModel.exists({ _id: wallOwnerId }))) return { status: 404, error: 'Không tìm thấy người dùng.' };
  if (await isBlockedBetween(me, wallOwnerId)) return { status: 403, error: 'Không thể đăng lên tường của người dùng này.' };
  const friendIds = await getFriendIds(me);
  if (!friendIds.has(wallOwnerId)) return { status: 403, error: 'Chỉ bạn bè mới được đăng lên tường của nhau.' };
  return null;
}

/** Đăng bài viết. */
postManageRouter.post('/', validate(createPostSchema), async (req, res) => {
  const me = req.userId;
  const { wallOwnerId, taggedUserIds = [], ...fields } = req.body;
  if (isEmptyPost(fields)) return res.status(400).json({ error: EMPTY_POST });

  const wallOwner = wallOwnerId === me ? undefined : wallOwnerId; // đăng lên tường của chính mình = bài bình thường
  if (wallOwner) {
    const problem = await checkWallPermission(me, wallOwner);
    if (problem) return res.status(problem.status).json({ error: problem.error });
  }

  const taggedIds = await validTags(taggedUserIds, me);
  const post = await PostModel.create({
    ...fields,
    author: me,
    wallOwner,
    taggedUsers: taggedIds,
    hashtags: extractHashtags(fields.content),
    topics: topicsFor(fields.content, fields.topics),
    poll: buildPoll(fields.poll),
  });
  await post.populate(POPULATE);

  // Thông báo cho chủ tường và những người được gắn thẻ
  const notify = (userId: string, content: string) =>
    createNotification({ user: userId, actor: me, type: 'system', content, targetId: post.id, targetType: 'post' });
  if (wallOwner) await notify(wallOwner, 'đã đăng một bài viết lên tường nhà bạn.');
  // Được gắn thẻ mà không xem được bài (vd bài "Chỉ mình tôi") thì không báo: bấm vào chỉ ra trang lỗi
  const taggedWhoCanView = await whoCanView(post, taggedIds);
  await Promise.all(taggedWhoCanView.map((userId) => notify(userId, 'đã gắn thẻ bạn trong một bài viết.')));

  res.json({ post: postToJson(post, me) });
  emitPostToViewers(post, 'post:new');
});

/** Xoá bài viết: tác giả xoá được bài của mình; chủ tường xoá được bài bạn bè đăng lên tường của mình. */
postManageRouter.delete('/:id', async (req, res) => {
  const me = req.userId;
  const post = await PostModel.findById(req.params.id);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  const authorId = getId(post.author);
  const isWallOwner = !!post.wallOwner && getId(post.wallOwner) === me;
  if (authorId !== me && !isWallOwner) return res.status(403).json({ error: 'Bạn không có quyền xoá bài viết này.' });

  // Xoá kèm bình luận và báo cáo của bài (không để lại dữ liệu mồ côi), xong hết mới trả lời
  await Promise.all([
    CommentModel.deleteMany({ post: post._id }),
    GroupReportModel.deleteMany({ post: post._id }),
    post.deleteOne(),
  ]);
  res.json({ ok: true });

  // Báo cho người đang xem để bài biến mất ngay trên màn hình của họ
  const payload = { postId: post.id };
  if (post.group) {
    emitToGroupMembers(getId(post.group), 'post:delete', payload, { exclude: me, adminsOnly: post.groupStatus === 'pending' });
  } else {
    emitToAllowedViewers(post.privacy, authorId, 'post:delete', payload, me);
  }
});
