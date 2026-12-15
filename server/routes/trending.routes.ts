import { Router } from 'express';
import type { PipelineStage } from 'mongoose';
import { PostModel } from '../models/Post';
import { requireAuth } from '../jwtAuth';
import { topicLabel } from '../topics';

// API xu hướng (/api/trending): chủ đề và hashtag được nhắc nhiều nhất trong 48 giờ qua (chỉ tính bài công khai ngoài nhóm, không tính reel).
// Kết quả dùng chung cho mọi người nên được nhớ trong 60 giây để không tính lại mỗi lần mở bảng tin.

export const trendingRouter = Router();
trendingRouter.use(requireAuth);

const WINDOW_MS = 48 * 3_600_000;
const CACHE_MS = 60_000;
let cache: { at: number; value: { topics: { id: string; label: string; count: number }[]; hashtags: { tag: string; count: number }[] } } | null = null;

/** Xoá bộ nhớ đệm (dùng cho test). */
export const resetTrendingCache = () => void (cache = null);

async function compute() {
  const match = { privacy: 'public', group: null, kind: { $ne: 'reel' }, createdAt: { $gte: new Date(Date.now() - WINDOW_MS) } };
  const top = (field: string): PipelineStage[] => [{ $match: match }, { $unwind: `$${field}` }, { $group: { _id: `$${field}`, count: { $sum: 1 } } }, { $sort: { count: -1, _id: 1 } }, { $limit: 6 }];
  const [topics, hashtags] = await Promise.all([PostModel.aggregate(top('topics')), PostModel.aggregate(top('hashtags'))]);
  return {
    topics: topics.map((t: { _id: string; count: number }) => ({ id: t._id, label: topicLabel(t._id), count: t.count })),
    hashtags: hashtags.map((h: { _id: string; count: number }) => ({ tag: h._id, count: h.count })),
  };
}

trendingRouter.get('/', async (_req, res) => {
  if (!cache || Date.now() - cache.at > CACHE_MS) cache = { at: Date.now(), value: await compute() };
  res.json(cache.value);
});
