import { Router } from 'express';
import { PostModel } from '../models/Post';
import { requireAuth } from '../jwtAuth';
import { topicLabel } from '../utils/topics';

// API xu hướng (/api/trending): chủ đề và hashtag được nhắc nhiều nhất trong 48 giờ qua (chỉ tính bài công khai ngoài nhóm, không tính reel).
// Ai xem cũng ra cùng một kết quả, nên kết quả được nhớ lại trong 60 giây ("cache") để không phải đếm lại mỗi lần mở bảng tin.

export const trendingRouter = Router();
trendingRouter.use(requireAuth);

const PERIOD_MS = 48 * 3_600_000;
const CACHE_MS = 60_000;
const TOP_COUNT = 6;

interface Trending {
  topics: { id: string; label: string; count: number }[];
  hashtags: { tag: string; count: number }[];
}
let cached: { time: number; trending: Trending } | null = null;

/** Xoá kết quả đang nhớ (dùng cho test). */
export function resetTrendingCache() {
  cached = null;
}

/** Đếm bài viết theo từng giá trị của trường `field` (topics / hashtags), lấy những giá trị xuất hiện nhiều nhất. */
async function countTop(field: 'topics' | 'hashtags'): Promise<{ _id: string; count: number }[]> {
  const recentPublicPosts = {
    privacy: 'public',
    group: null,
    kind: { $ne: 'reel' },
    createdAt: { $gte: new Date(Date.now() - PERIOD_MS) },
  };
  return PostModel.aggregate([
    { $match: recentPublicPosts },
    { $unwind: `$${field}` }, // bài có 3 hashtag → tách thành 3 dòng để đếm riêng từng hashtag
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: TOP_COUNT },
  ]);
}

async function computeTrending(): Promise<Trending> {
  const [topics, hashtags] = await Promise.all([countTop('topics'), countTop('hashtags')]);
  return {
    topics: topics.map(({ _id, count }) => ({ id: _id, label: topicLabel(_id), count })),
    hashtags: hashtags.map(({ _id, count }) => ({ tag: _id, count })),
  };
}

trendingRouter.get('/', async (_req, res) => {
  const now = Date.now();
  if (!cached || now - cached.time > CACHE_MS) cached = { time: now, trending: await computeTrending() };
  res.json(cached.trending);
});
