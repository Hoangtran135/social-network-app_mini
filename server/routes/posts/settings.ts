import { Router } from 'express';
import { PostModel } from '../../models/Post';
import { CommentModel } from '../../models/Comment';
import { validate, pinCommentSchema } from '../../validation';
import { postToJson, getId } from '../../format';
import { canManagePost } from '../../rules/postManagers';
import { emitPostToViewers, GROUP_POST_ERROR, POPULATE, POST_NOT_FOUND } from './helpers';

// Chủ bài điều chỉnh bài của mình: ghim bài lên đầu trang cá nhân, tắt bình luận, ghim một bình luận.

export const postSettingsRouter = Router();

/** Ghim / bỏ ghim bài viết lên đầu trang cá nhân (chỉ tác giả). */
postSettingsRouter.post('/:id/pin', async (req, res) => {
  const post = await PostModel.findById(req.params.id).populate(POPULATE);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  if (getId(post.author) !== req.userId) return res.status(403).json({ error: 'Bạn không có quyền ghim bài viết này.' });
  if (post.group) return res.status(400).json({ error: GROUP_POST_ERROR });

  post.pinned = !post.pinned;
  await post.save();
  res.json({ post: postToJson(post, req.userId) });
  emitPostToViewers(post, 'post:update');
});

/** Tắt / bật bình luận (chỉ tác giả). */
postSettingsRouter.post('/:id/toggle-comments', async (req, res) => {
  const post = await PostModel.findById(req.params.id).populate(POPULATE);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  if (getId(post.author) !== req.userId) return res.status(403).json({ error: 'Bạn không có quyền tắt bình luận của bài viết này.' });

  post.commentsDisabled = !post.commentsDisabled;
  await post.save();
  res.json({ post: postToJson(post, req.userId) });
  emitPostToViewers(post, 'post:update');
});

/** Ghim một bình luận gốc lên đầu khung bình luận (ai được ghim: xem server/rules/postManagers.ts). Gửi lại đúng bình luận đang ghim = bỏ ghim. */
postSettingsRouter.post('/:id/pin-comment', validate(pinCommentSchema), async (req, res) => {
  const post = await PostModel.findById(req.params.id).populate(POPULATE);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  if (!(await canManagePost(post, req.userId))) return res.status(403).json({ error: 'Bạn không có quyền ghim bình luận trong bài viết này.' });

  const comment = await CommentModel.findById(req.body.commentId).select('post parent');
  const isInThisPost = !!comment && getId(comment.post) === post.id;
  if (!isInThisPost) return res.status(404).json({ error: 'Không tìm thấy bình luận trong bài viết này.' });
  if (comment.parent) return res.status(400).json({ error: 'Chỉ ghim được bình luận gốc, không ghim câu trả lời.' });

  const isPinnedNow = !!post.pinnedComment && getId(post.pinnedComment) === comment.id;
  post.pinnedComment = isPinnedNow ? undefined : comment._id;
  await post.save();
  res.json({ post: postToJson(post, req.userId) });
  emitPostToViewers(post, 'post:update');
});
