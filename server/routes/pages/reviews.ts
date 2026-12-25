import { Router } from 'express';
import { PageModel } from '../../models/Page';
import { PageReviewModel } from '../../models/PageReview';
import { validate, reviewSchema } from '../../validation';
import { userToJson, getId, Doc } from '../../format';
import { isBlockedBetween } from '../../rules/privacyRules';
import { pageParams } from '../../utils/pagination';
import { isAdminOf } from '../../rules/pageRules';
import { emitToPageAdmins, notifyAboutPage, withPage } from './helpers';

// Đánh giá trang: 1–5 sao kèm nhận xét, mỗi người một đánh giá.

export const pageReviewsRouter = Router();

/**
 * Tính lại điểm trung bình + số lượt đánh giá rồi lưu sẵn trên trang (để danh sách trang không phải tính lại mỗi lần mở).
 * `aggregate` là cách nhờ MongoDB tính toán trên nhiều bản ghi: $match = lọc, $group = gom lại và tính.
 */
async function refreshRating(pageId: unknown) {
  const [result] = await PageReviewModel.aggregate([
    { $match: { page: pageId } },
    { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  const ratingAvg = result ? Math.round(result.avg * 10) / 10 : 0; // làm tròn 1 chữ số, vd 4.3
  const ratingCount = result ? result.count : 0;
  await PageModel.updateOne({ _id: pageId }, { ratingAvg, ratingCount });
  return { ratingAvg, ratingCount };
}

/** Số lượt đánh giá của từng mức sao, theo thứ tự 1 sao → 5 sao. Vd [0, 1, 0, 4, 10]. */
async function countByStar(pageId: unknown): Promise<number[]> {
  const rows: { _id: number; count: number }[] = await PageReviewModel.aggregate([
    { $match: { page: pageId } },
    { $group: { _id: '$rating', count: { $sum: 1 } } },
  ]);
  return [1, 2, 3, 4, 5].map((star) => rows.find((row) => row._id === star)?.count ?? 0);
}

function reviewToJson(review: Doc, viewerId: string) {
  return {
    id: getId(review),
    user: userToJson(review.user),
    rating: review.rating,
    text: review.text || '',
    createdAt: review.createdAt,
    updatedAt: review.updatedAt,
    mine: getId(review.user) === viewerId,
  };
}

/** Đánh giá của trang: danh sách (mới nhất trước), đánh giá của mình, điểm trung bình và số lượt theo từng mức sao. */
pageReviewsRouter.get('/:id/reviews', withPage, async (req, res) => {
  const { page } = res.locals;
  const me = req.userId;
  const { limit, skip } = pageParams(req.query, 20);
  const [reviews, mine, histogram] = await Promise.all([
    PageReviewModel.find({ page: page._id }).sort({ createdAt: -1 }).limit(limit).skip(skip).populate('user'),
    PageReviewModel.findOne({ page: page._id, user: me }).populate('user'),
    countByStar(page._id),
  ]);
  res.json({
    reviews: reviews.filter((review: Doc) => review.user).map((review: Doc) => reviewToJson(review, me)),
    mine: mine ? reviewToJson(mine, me) : null,
    summary: { avg: page.ratingAvg || 0, count: page.ratingCount || 0, histogram },
  });
});

/** Đánh giá, hoặc sửa đánh giá của mình. Quản trị viên không tự đánh giá trang mình; người có quan hệ chặn với chủ trang cũng không được. */
pageReviewsRouter.post('/:id/reviews', withPage, validate(reviewSchema), async (req, res) => {
  const { page } = res.locals;
  const me = req.userId;
  const { rating, text } = req.body;
  const ownerId = getId(page.owner);
  if (isAdminOf(page, me)) return res.status(403).json({ error: 'Quản trị viên không thể tự đánh giá trang của mình.' });
  if (await isBlockedBetween(me, ownerId)) return res.status(403).json({ error: 'Không thể đánh giá trang này.' });

  const myReview = { page: page._id, user: me };
  const isFirstTime = !(await PageReviewModel.exists(myReview));
  // upsert: chưa có đánh giá thì tạo mới, có rồi thì sửa
  const options = { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true } as const;
  const review = await PageReviewModel.findOneAndUpdate(myReview, { rating, text }, options).populate('user');
  const summary = await refreshRating(page._id);
  if (isFirstTime) await notifyAboutPage(page, ownerId, me, `đã đánh giá ${rating} sao cho trang "${page.name}" của bạn.`);
  res.json({ review: reviewToJson(review, me), summary });
  emitToPageAdmins(page, me);
});

/** Xoá đánh giá của mình. */
pageReviewsRouter.delete('/:id/reviews', withPage, async (req, res) => {
  const { page } = res.locals;
  await PageReviewModel.deleteOne({ page: page._id, user: req.userId });
  const summary = await refreshRating(page._id);
  res.json({ ok: true, summary });
  emitToPageAdmins(page, req.userId);
});
