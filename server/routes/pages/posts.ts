import { Router } from 'express';
import { PostModel } from '../../models/Post';
import { CommentModel } from '../../models/Comment';
import { validate, createPagePostSchema } from '../../validation';
import { postToJson, Doc } from '../../format';
import { emitToAllowedViewers, getBlockedIds } from '../../rules/privacyRules';
import { pageParams } from '../../utils/pagination';
import { publishDueScheduledPosts, publishPagePost } from '../../services/pagePosts';
import { EMPTY_POST, isEmptyPost, POPULATE, POST_NOT_FOUND } from '../posts/helpers';
import { requirePageEditor, withPage } from './helpers';

// Bài viết đăng với tư cách trang. Bài của trang luôn công khai nên mọi sự kiện đều gửi theo quyền 'public'.

export const pagePostsRouter = Router();

const MAX_PINNED = 3;

/** Bài viết của trang: bài ghim trước, rồi mới nhất trước. Bỏ bài của người có quan hệ chặn với người xem. */
pagePostsRouter.get('/:id/posts', withPage, async (req, res) => {
  await publishDueScheduledPosts(); // bài hẹn giờ vừa đến giờ thì đăng luôn, không chờ vòng kiểm tra mỗi phút
  const { limit, skip } = pageParams(req.query, 30);
  const blockedIds = await getBlockedIds(req.userId);
  const filter = { page: res.locals.page._id, author: { $nin: [...blockedIds] } };
  const [posts, total] = await Promise.all([
    PostModel.find(filter).sort({ pinned: -1, createdAt: -1 }).limit(limit).skip(skip).populate(POPULATE),
    PostModel.countDocuments(filter),
  ]);
  res.json({ posts: posts.map((post: Doc) => postToJson(post, req.userId)), total });
});

/** Đăng bài với tư cách trang (chủ trang, quản trị viên, biên tập viên). */
pagePostsRouter.post('/:id/posts', withPage, requirePageEditor, validate(createPagePostSchema), async (req, res) => {
  if (isEmptyPost(req.body)) return res.status(400).json({ error: EMPTY_POST });
  const post = await publishPagePost(res.locals.page._id, req.userId, req.body);
  res.json({ post: postToJson(post, req.userId) });
});

/** Tìm bài theo :postId, và bài đó phải thuộc đúng trang đang xét. */
function findPagePost(pageId: unknown, postId: string) {
  return PostModel.findOne({ _id: postId, page: pageId });
}

/** Ghim / bỏ ghim một bài của trang (tối đa 3 bài ghim). */
pagePostsRouter.post('/:id/posts/:postId/pin', withPage, requirePageEditor, async (req, res) => {
  const pageId = res.locals.page._id;
  const post = await findPagePost(pageId, req.params.postId);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  if (!post.pinned) {
    const pinnedCount = await PostModel.countDocuments({ page: pageId, pinned: true });
    if (pinnedCount >= MAX_PINNED) return res.status(400).json({ error: 'Chỉ ghim được tối đa 3 bài trên trang.' });
  }

  post.pinned = !post.pinned;
  await post.save();
  await post.populate(POPULATE);
  res.json({ post: postToJson(post, req.userId) });
  emitToAllowedViewers('public', req.userId, 'post:update', { post: postToJson(post) });
});

/** Xoá bài của trang (chủ trang, quản trị viên, biên tập viên; kể cả bài do người khác trong đội đăng). */
pagePostsRouter.delete('/:id/posts/:postId', withPage, requirePageEditor, async (req, res) => {
  const post = await findPagePost(res.locals.page._id, req.params.postId);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  await CommentModel.deleteMany({ post: post._id });
  await post.deleteOne();
  emitToAllowedViewers('public', req.userId, 'post:delete', { postId: post.id }, req.userId);
  res.json({ ok: true });
});
