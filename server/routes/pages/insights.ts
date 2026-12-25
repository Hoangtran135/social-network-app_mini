import { Router } from 'express';
import { PageFollowModel } from '../../models/PageFollow';
import { PostModel } from '../../models/Post';
import { CommentModel } from '../../models/Comment';
import { getId, Doc } from '../../format';
import { requirePageTeam, withPage } from './helpers';

// Thống kê của trang (cả đội quản lý trang): người theo dõi mới và bình luận mới theo từng ngày, tổng tương tác,
// 3 bài nổi bật, điểm đánh giá.

export const pageInsightsRouter = Router();

const DAYS = 14; // xem 14 ngày gần nhất
const TOP_POSTS = 3;
const DAY_MS = 24 * 3_600_000;
const VIETNAM_OFFSET = 7 * 3_600_000; // giờ Việt Nam = giờ quốc tế (UTC) + 7

/** Các ngày gần đây theo giờ Việt Nam, cũ → mới. Vd ['2026-12-04', ..., '2026-12-17']. */
function recentDays(): string[] {
  const nowInVietnam = Date.now() + VIETNAM_OFFSET;
  const days: string[] = [];
  for (let daysAgo = DAYS - 1; daysAgo >= 0; daysAgo--) {
    days.push(new Date(nowInVietnam - daysAgo * DAY_MS).toISOString().slice(0, 10));
  }
  return days;
}

/** Đếm số bản ghi theo từng ngày (giờ Việt Nam) trong 14 ngày gần nhất. Ngày không có gì vẫn có mặt với số 0 (để biểu đồ đủ cột). */
async function countByDay(model: typeof PostModel, match: Record<string, unknown>) {
  const days = recentDays();
  const startOfFirstDay = new Date(`${days[0]}T00:00:00+07:00`);
  const dayOfRecord = { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+07:00' } };
  const rows: { _id: string; count: number }[] = await model.aggregate([
    { $match: { ...match, createdAt: { $gte: startOfFirstDay } } },
    { $group: { _id: dayOfRecord, count: { $sum: 1 } } },
  ]);
  return days.map((date) => ({ date, count: rows.find((row) => row._id === date)?.count ?? 0 }));
}

/** Điểm nổi bật của một bài: bình luận và chia sẻ tốn công hơn thả cảm xúc nên được tính nhiều hơn. */
function engagementScore(post: Doc) {
  return post.reactions.length + 2 * post.commentsCount + 3 * post.sharesCount;
}

function topPostToJson(post: Doc) {
  return {
    id: getId(post),
    content: (post.content || '').slice(0, 100),
    reactions: post.reactions.length,
    comments: post.commentsCount,
    shares: post.sharesCount,
    createdAt: post.createdAt,
  };
}

pageInsightsRouter.get('/:id/insights', withPage, requirePageTeam, async (_req, res) => {
  const { page } = res.locals;
  const posts = await PostModel.find({ page: page._id }).select('content reactions commentsCount sharesCount createdAt').lean();
  const [followers, comments] = await Promise.all([
    countByDay(PageFollowModel, { page: page._id }),
    countByDay(CommentModel, { post: { $in: posts.map((post: Doc) => post._id) } }),
  ]);

  let newFollowers = 0;
  for (const day of followers) newFollowers += day.count;

  const totals = { followers: page.followersCount || 0, posts: posts.length, reactions: 0, comments: 0, shares: 0 };
  for (const post of posts) {
    totals.reactions += post.reactions.length;
    totals.comments += post.commentsCount;
    totals.shares += post.sharesCount;
  }

  const bestFirst = [...posts].sort((a: Doc, b: Doc) => engagementScore(b) - engagementScore(a));
  res.json({
    followers,
    newFollowers,
    comments,
    totals,
    topPosts: bestFirst.slice(0, TOP_POSTS).map(topPostToJson),
    rating: { avg: page.ratingAvg || 0, count: page.ratingCount || 0 },
  });
});
