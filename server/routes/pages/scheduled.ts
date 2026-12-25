import { Router } from 'express';
import { ScheduledPostModel } from '../../models/ScheduledPost';
import { validate, schedulePagePostSchema } from '../../validation';
import { postToJson, userToJson, getId, Doc } from '../../format';
import { publishDueScheduledPosts, publishScheduledPost } from '../../services/pagePosts';
import { EMPTY_POST, isEmptyPost } from '../posts/helpers';
import { requirePageEditor, withPage } from './helpers';

// Bài hẹn giờ của trang (chủ trang, quản trị viên, biên tập viên): xem danh sách, hẹn giờ, huỷ, đăng ngay.
// Đến giờ thì server tự đăng (vòng kiểm tra mỗi phút trong services/pagePosts.ts).

export const pageScheduledRouter = Router();

const MIN_LEAD_MS = 5 * 60_000; // phải hẹn sau ít nhất 5 phút
const MAX_LEAD_MS = 30 * 86_400_000; // và không quá 30 ngày
const NOT_FOUND = 'Không tìm thấy bài hẹn giờ.';

function scheduledToJson(scheduled: Doc) {
  const { fields } = scheduled;
  return {
    id: getId(scheduled),
    content: fields.content || '',
    images: fields.images || [],
    video: fields.video,
    hasPoll: !!fields.poll,
    publishAt: new Date(scheduled.publishAt).toISOString(),
    author: scheduled.author?.name ? userToJson(scheduled.author) : undefined,
    createdAt: scheduled.createdAt,
  };
}

/** Các bài đang chờ đăng của trang (sắp đến giờ trước). */
pageScheduledRouter.get('/:id/scheduled', withPage, requirePageEditor, async (_req, res) => {
  await publishDueScheduledPosts(); // bài đã đến giờ thì đăng luôn rồi mới liệt kê
  const posts = await ScheduledPostModel.find({ page: res.locals.page._id }).sort({ publishAt: 1 }).populate('author');
  res.json({ posts: posts.map(scheduledToJson) });
});

/** Hẹn giờ một bài: thời điểm đăng phải sau ít nhất 5 phút và trong vòng 30 ngày. */
pageScheduledRouter.post('/:id/scheduled', withPage, requirePageEditor, validate(schedulePagePostSchema), async (req, res) => {
  const { publishAt, ...fields } = req.body;
  if (isEmptyPost(fields)) return res.status(400).json({ error: EMPTY_POST });
  const when = new Date(publishAt);
  const lead = when.getTime() - Date.now();
  if (lead < MIN_LEAD_MS) return res.status(400).json({ error: 'Hãy hẹn giờ đăng sau ít nhất 5 phút nữa.' });
  if (lead > MAX_LEAD_MS) return res.status(400).json({ error: 'Chỉ hẹn giờ đăng trong vòng 30 ngày.' });

  const scheduled = await ScheduledPostModel.create({ page: res.locals.page._id, author: req.userId, fields, publishAt: when });
  await scheduled.populate('author');
  res.status(201).json({ post: scheduledToJson(scheduled) });
});

/** Huỷ một bài hẹn giờ. */
pageScheduledRouter.delete('/:id/scheduled/:scheduledId', withPage, requirePageEditor, async (req, res) => {
  const removed = await ScheduledPostModel.findOneAndDelete({ _id: req.params.scheduledId, page: res.locals.page._id });
  if (!removed) return res.status(404).json({ error: NOT_FOUND });
  res.json({ ok: true });
});

/** Đăng ngay một bài hẹn giờ (không chờ đến giờ). */
pageScheduledRouter.post('/:id/scheduled/:scheduledId/publish', withPage, requirePageEditor, async (req, res) => {
  const post = await publishScheduledPost(req.params.scheduledId, res.locals.page._id);
  if (!post) return res.status(404).json({ error: NOT_FOUND });
  res.json({ post: postToJson(post, req.userId) });
});
