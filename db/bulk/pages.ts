// Bước 4 của dữ liệu lớn: trang, người theo dõi trang và đánh giá trang.
import { PageModel } from '../../server/models/Page';
import { PageFollowModel } from '../../server/models/PageFollow';
import { PageReviewModel } from '../../server/models/PageReview';
import { topicsFor } from '../../server/utils/topics';
import { chance, daysAgo, pick, randInt, sample, weighted } from '../seed-random';
import { CITIES, PAGE_NAMES, REVIEW_TEXTS, pageContact } from '../seed-content';
import { PAGE_IMAGE_TAG } from '../seed-topics';
import { Id, countBy, insertInBatches, log } from './helpers';

/** Một trang đã tạo. */
export type SeededPage = { id: Id; name: string; owner: Id };

const PAGE_CATEGORIES = ['brand', 'business', 'community', 'public_figure', 'entertainment', 'education'];

/** Tỉ lệ số sao như thật: thiên về điểm cao (5 sao chiếm 40 phần, 4 sao 30 phần, ...). */
const RATING_WEIGHTS = [
  [5, 40],
  [4, 30],
  [3, 15],
  [2, 8],
  [1, 7],
] as const;

/** Tạo các trang trong PAGE_NAMES, kèm người theo dõi và đánh giá. */
export async function createPages(userIds: Id[]): Promise<SeededPage[]> {
  const pageDocs = PAGE_NAMES.map((name, i) => ({
    name,
    category: pick(PAGE_CATEGORIES),
    description: `Trang chính thức của ${name}. Theo dõi để cập nhật tin mới mỗi ngày.`,
    address: pick(CITIES),
    topics: topicsFor(`${name} ${PAGE_IMAGE_TAG[name] ?? ''}`),
    ...pageContact(name, i),
    owner: pick(userIds),
  }));
  const pages = await insertInBatches<{ _id: Id; owner: Id }>(PageModel, pageDocs);

  // Người theo dõi: mỗi trang 30–200 người
  const follows = [];
  for (const page of pages) {
    for (const user of sample(userIds, randInt(30, 200))) {
      follows.push({ page: page._id, user });
    }
  }
  await insertInBatches(PageFollowModel, follows);

  const followerCounts = countBy(follows, (follow) => String(follow.page));
  await PageModel.bulkWrite(
    pages.map((page) => ({
      updateOne: { filter: { _id: page._id }, update: { $set: { followersCount: followerCounts.get(String(page._id)) || 0 } } },
    }))
  );

  // Đánh giá của khách: 4–40 đánh giá mỗi trang (chủ trang không tự đánh giá); 70% đánh giá có kèm lời nhận xét
  const reviews = [];
  for (const page of pages) {
    const notOwner = userIds.filter((userId) => String(userId) !== String(page.owner));
    for (const user of sample(notOwner, randInt(4, 40))) {
      const rating = weighted(RATING_WEIGHTS);
      let text = '';
      if (chance(0.7)) text = pick(REVIEW_TEXTS[rating]);
      reviews.push({ page: page._id, user, rating, text, createdAt: daysAgo(300) });
    }
  }
  await insertInBatches(PageReviewModel, reviews);

  // Lưu sẵn điểm trung bình (làm tròn 1 chữ số thập phân) và số đánh giá trên mỗi trang
  const reviewCounts = countBy(reviews, (review) => String(review.page));
  const ratingSums = new Map<string, number>();
  for (const review of reviews) {
    const pageId = String(review.page);
    ratingSums.set(pageId, (ratingSums.get(pageId) || 0) + review.rating);
  }
  await PageModel.bulkWrite(
    pages.map((page) => {
      const count = reviewCounts.get(String(page._id)) || 0;
      const sum = ratingSums.get(String(page._id)) || 0;
      const average = Math.round((sum / count) * 10) / 10;
      return { updateOne: { filter: { _id: page._id }, update: { $set: { ratingAvg: average, ratingCount: count } } } };
    })
  );

  log(`${pages.length} trang, ${follows.length} lượt theo dõi trang, ${reviews.length} đánh giá`);
  return pages.map((page, i) => ({ id: page._id, name: PAGE_NAMES[i], owner: page.owner }));
}
