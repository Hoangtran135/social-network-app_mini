import mongoose from 'mongoose';
import { PostModel } from '../models/Post';
import { CommentModel } from '../models/Comment';
import { SignalModel } from '../models/Signal';
import { Doc } from '../format';
import { addTo } from '../utils/counting';

// HỒ SƠ SỞ THÍCH của một người = mỗi chủ đề được bao nhiêu điểm. Vd Map { 'travel' → 5.2, 'food' → 1.5, 'sport' → -2 }.
// Điểm âm nghĩa là người này né chủ đề đó.
//
// Điểm đến từ đâu:
//   • chủ đề tự chọn lúc đăng ký / trong hồ sơ ............ +3
//   • bài đã thả cảm xúc +1, đã bình luận +2, tự đăng +1,5 . bài càng cũ điểm càng giảm (nhưng không dưới 20%)
//   • hành vi: xem +0,3 · dừng lại đọc tới +1,2 · bấm mở +1 · lưu +2 · chia sẻ +3 . giảm một nửa sau mỗi 14 ngày
//   • không thích: ẩn bài −2 · "không quan tâm chủ đề này" −3 ................... cũng giảm dần như trên

export type InterestProfile = Map<string, number>;

/** Số điểm của từng loại hành động. */
export const WEIGHTS = {
  declared: 3, // tự chọn chủ đề
  reaction: 1,
  comment: 2,
  ownPost: 1.5,
  view: 0.3,
  dwellMax: 1.2, // dừng lại đọc: đọc càng lâu càng nhiều điểm, tối đa chừng này
  click: 1,
  save: 2,
  share: 3,
  hide: -2,
  notInterested: -3,
};

/** Chỉ xét chừng này bản ghi gần nhất của mỗi loại, để luôn tính nhanh. */
const LOOKBACK = { reactions: 200, comments: 100, ownPosts: 50, signals: 500 };

export const DAY_MS = 24 * 3_600_000;
const SIGNAL_HALF_LIFE = 14; // ngày
const POST_HALF_LIFE = 30; // ngày
const MIN_POST_FACTOR = 0.2;
const FULL_READ_MS = 10_000; // dừng lại 10 giây trở lên = đọc kỹ

/** Hệ số giảm theo thời gian ("nửa đời"): hôm nay = 1, sau halfLife ngày = 0,5, sau 2 lần halfLife = 0,25... */
function decay(createdAt: Date, now: number, halfLife: number) {
  const ageDays = Math.max(0, now - new Date(createdAt).getTime()) / DAY_MS;
  return Math.pow(0.5, ageDays / halfLife);
}

/** Điểm của một hành vi (chưa giảm theo thời gian). `ms` = thời gian dừng lại đọc. */
export function signalWeight(type: string, ms = 0) {
  switch (type) {
    case 'view':
      return WEIGHTS.view;
    case 'dwell':
      return Math.min(ms / FULL_READ_MS, 1) * WEIGHTS.dwellMax;
    case 'click':
      return WEIGHTS.click;
    case 'save':
      return WEIGHTS.save;
    case 'share':
      return WEIGHTS.share;
    case 'hide':
      return WEIGHTS.hide;
    default:
      return WEIGHTS.notInterested;
  }
}

/** Tính hồ sơ sở thích. `declared` = các chủ đề người này tự chọn. Người mới chưa có hoạt động thì hồ sơ chỉ có các chủ đề đó. */
export async function getInterestProfile(userId: string, declared: string[] = [], now = Date.now()): Promise<InterestProfile> {
  const me = new mongoose.Types.ObjectId(userId);
  const hasTopics = { 'topics.0': { $exists: true } };
  const [reactedPosts, myComments, myPosts, signals] = await Promise.all([
    PostModel.find({ 'reactions.userId': me, ...hasTopics })
      .sort({ createdAt: -1 })
      .limit(LOOKBACK.reactions)
      .select('topics createdAt')
      .lean(),
    CommentModel.find({ author: me }).sort({ createdAt: -1 }).limit(LOOKBACK.comments).select('post').lean(),
    PostModel.find({ author: me, ...hasTopics })
      .sort({ createdAt: -1 })
      .limit(LOOKBACK.ownPosts)
      .select('topics createdAt')
      .lean(),
    SignalModel.find({ user: me }).sort({ createdAt: -1 }).limit(LOOKBACK.signals).select('type ms topics createdAt').lean(),
  ]);
  const commentedPosts = await PostModel.find({ _id: { $in: myComments.map((comment: Doc) => comment.post) } })
    .select('topics createdAt')
    .lean();

  const profile: InterestProfile = new Map();
  const addTopics = (topics: string[] | undefined, points: number) => {
    for (const topic of topics ?? []) addTo(profile, topic, points);
  };
  const addPosts = (posts: Doc[], points: number) => {
    for (const post of posts) {
      const ageFactor = Math.max(MIN_POST_FACTOR, decay(post.createdAt, now, POST_HALF_LIFE));
      addTopics(post.topics, points * ageFactor);
    }
  };

  addTopics(declared, WEIGHTS.declared);
  addPosts(reactedPosts, WEIGHTS.reaction);
  addPosts(commentedPosts, WEIGHTS.comment);
  addPosts(myPosts, WEIGHTS.ownPost);
  for (const signal of signals) {
    const points = signalWeight(signal.type, signal.ms) * decay(signal.createdAt, now, SIGNAL_HALF_LIFE);
    addTopics(signal.topics, points);
  }
  return profile;
}

/** Điểm lớn nhất trong hồ sơ (không kể dấu). Chia cho số này để đưa mọi điểm về khoảng 0..1. */
function maxPoints(profile: InterestProfile) {
  let max = 0;
  for (const points of profile.values()) max = Math.max(max, Math.abs(points));
  return max;
}

/** Mức THÍCH các chủ đề này: mỗi chủ đề góp từ 0 (không quan tâm) tới 1 (thích nhất). */
export function interestMatch(topics: string[], profile: InterestProfile) {
  const max = maxPoints(profile);
  let total = 0;
  for (const topic of topics) {
    const points = profile.get(topic) ?? 0;
    if (points > 0) total += points / max;
  }
  return total;
}

/** Mức NÉ các chủ đề này (những chủ đề có điểm âm): mỗi chủ đề góp từ 0 tới 1. */
export function dislikeMatch(topics: string[], profile: InterestProfile) {
  const max = maxPoints(profile);
  let total = 0;
  for (const topic of topics) {
    const points = profile.get(topic) ?? 0;
    if (points < 0) total += -points / max;
  }
  return total;
}

/** Các chủ đề trong danh sách mà người này thích (điểm dương). */
export function likedTopics(topics: string[], profile: InterestProfile) {
  return topics.filter((topic) => (profile.get(topic) ?? 0) > 0);
}
