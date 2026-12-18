import { Router } from 'express';
import { PostModel } from '../models/Post';
import { requireAuth } from '../jwtAuth';
import { validate, createReelSchema } from '../validation';
import { postToJson, getId, Doc } from '../format';
import { canView, getFriendAndBlockedIds, visibleToViewerFilter } from '../rules/privacyRules';
import { pageParams } from '../utils/pagination';
import { extractHashtags } from '../utils/hashtags';
import { topicsFor } from '../utils/topics';
import { rankReels } from '../recommend';
import { POPULATE } from './posts/helpers';

// API Reels (/api/reels): video ngắn dọc.
// Reel thực chất là một bài viết có kind = 'reel', nên thả cảm xúc, bình luận, quyền riêng tư dùng lại đúng API bài viết.
// Reel KHÔNG hiện ở bảng tin / trang cá nhân, chỉ hiện ở mục Reels.

export const reelsRouter = Router();
reelsRouter.use(requireAuth);

const MAX_CANDIDATES = 200; // chỉ xếp hạng trong số 200 reel mới nhất, để chi phí không tăng theo tổng số reel
const REEL_NOT_FOUND = 'Không tìm thấy reel.';

/** Lấy reel theo id. Không tồn tại hoặc không được phép xem → null. */
async function findVisibleReel(id: string, viewerId: string) {
  const reel = await PostModel.findOne({ _id: id, kind: 'reel' });
  if (!reel) return null;
  const canSee = await canView(getId(reel.author), viewerId, reel.privacy);
  return canSee ? reel : null;
}

/** Danh sách reel, hợp với người xem nhất đứng trước (cách chấm điểm: server/recommend/reels.ts). */
reelsRouter.get('/', async (req, res) => {
  const me = req.userId;
  const { limit, skip } = pageParams(req.query, 10);
  const { friendIds, blockedIds } = await getFriendAndBlockedIds(me);
  // Lọc quyền xem ngay trong truy vấn → cả 200 ứng viên đều là reel xem được
  const candidates = await PostModel.find({ kind: 'reel', hiddenBy: { $ne: me }, ...visibleToViewerFilter(me, friendIds, blockedIds) })
    .sort({ createdAt: -1 })
    .limit(MAX_CANDIDATES)
    .populate(POPULATE);
  const ranked = await rankReels(me, candidates);
  res.json({ reels: ranked.slice(skip, skip + limit).map((reel: Doc) => postToJson(reel, me)) });
});

/** Một reel (để mở thẳng từ kết quả tìm kiếm / liên kết). */
reelsRouter.get('/:id', async (req, res) => {
  const reel = await findVisibleReel(req.params.id, req.userId);
  if (!reel) return res.status(404).json({ error: REEL_NOT_FOUND });
  await reel.populate(POPULATE);
  res.json({ reel: postToJson(reel, req.userId) });
});

/** Đăng reel: bắt buộc có video; chú thích tối đa 300 ký tự; công khai hoặc chỉ bạn bè. */
reelsRouter.post('/', validate(createReelSchema), async (req, res) => {
  const { video, caption, privacy } = req.body;
  const reel = await PostModel.create({
    author: req.userId,
    kind: 'reel',
    video,
    content: caption,
    privacy,
    hashtags: extractHashtags(caption),
    topics: topicsFor(caption),
  });
  await reel.populate(POPULATE);
  res.json({ reel: postToJson(reel, req.userId) });
});

/** Ghi nhận một lượt xem. */
reelsRouter.post('/:id/view', async (req, res) => {
  const reel = await findVisibleReel(req.params.id, req.userId);
  if (!reel) return res.status(404).json({ error: REEL_NOT_FOUND });
  const updated = await PostModel.findByIdAndUpdate(reel._id, { $inc: { viewsCount: 1 } }, { returnDocument: 'after' });
  res.json({ viewsCount: updated?.viewsCount ?? 0 });
});
