import { Router } from 'express';
import { PostModel } from '../../models/Post';
import { postToJson, getId } from '../../format';
import { emitToGroupMembers } from '../../rules/groupRules';
import { emitToUser } from '../../socketServer';
import { POPULATE } from '../posts/helpers';
import { withGroup, requireAdmin, notifyGroup, removePost } from './helpers';

// Quản trị viên duyệt hoặc từ chối bài đang chờ (khi nhóm bật "duyệt bài trước khi đăng").

export const groupPendingPostsRouter = Router();

const PENDING_POST_NOT_FOUND = 'Không tìm thấy bài viết đang chờ duyệt.';

/** Duyệt bài: bài hiện cho cả nhóm. */
groupPendingPostsRouter.post('/:id/posts/:postId/approve', withGroup, requireAdmin, async (req, res) => {
  const { group } = res.locals;
  const me = req.userId;
  const pendingPost = { _id: req.params.postId, group: group._id, groupStatus: 'pending' };
  const post = await PostModel.findOneAndUpdate(pendingPost, { groupStatus: 'approved' }, { returnDocument: 'after' }).populate(POPULATE);
  if (!post) return res.status(404).json({ error: PENDING_POST_NOT_FOUND });

  const authorId = getId(post.author);
  if (authorId !== me) await notifyGroup(authorId, me, group, `đã duyệt bài viết của bạn trong nhóm "${group.name}".`);
  await emitToGroupMembers(group.id, 'post:new', { post: postToJson(post) }, { exclude: me, hideFromBlockedBy: authorId });
  res.json({ post: postToJson(post, me) });
});

/** Từ chối bài: bài bị xoá. */
groupPendingPostsRouter.post('/:id/posts/:postId/reject', withGroup, requireAdmin, async (req, res) => {
  const { group } = res.locals;
  const me = req.userId;
  const post = await PostModel.findOne({ _id: req.params.postId, group: group._id, groupStatus: 'pending' });
  if (!post) return res.status(404).json({ error: PENDING_POST_NOT_FOUND });

  const authorId = getId(post.author);
  await removePost(post);
  if (authorId !== me) await notifyGroup(authorId, me, group, `đã từ chối bài viết của bạn trong nhóm "${group.name}".`);
  // Gỡ bài khỏi màn hình của tác giả và của các quản trị viên khác
  emitToUser(authorId, 'post:delete', { postId: post.id });
  await emitToGroupMembers(group.id, 'post:delete', { postId: post.id }, { exclude: me, adminsOnly: true });
  res.json({ ok: true });
});
