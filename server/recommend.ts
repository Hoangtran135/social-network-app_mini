import mongoose from 'mongoose';
import { PostModel } from './models/Post';
import { CommentModel } from './models/Comment';
import { UserModel } from './models/User';
import { FollowModel } from './models/Follow';
import { FriendshipModel } from './models/Friendship';
import { SignalModel } from './models/Signal';
import { ReportModel } from './models/Report';
import { GroupModel } from './models/Group';
import { GroupMemberModel } from './models/GroupMember';
import { PageModel } from './models/Page';
import { PageFollowModel } from './models/PageFollow';
import { getFriendIds } from './privacyRules';
import { topicLabel } from './topics';
import { Doc, getId } from './formatResponse';
import { escapeRegex } from './regex';
import { closenessLevel, getCloseness } from './closeness';

// THUẬT TOÁN GỢI Ý theo điểm chung và HÀNH VI (không cần AI bên ngoài, chạy ngay trong server):
//   1) Hồ sơ sở thích của một người = điểm theo từng chủ đề. Nguồn điểm:
//        • câu trả lời lúc đăng ký / trong hồ sơ (chủ đề đã chọn)                                  → +3
//        • bài đã thả cảm xúc +1, đã bình luận +2, tự đăng +1,5   (giảm dần theo tuổi của bài, tối thiểu 20%)
//        • CỬ CHỈ: xem bài +0,3 · dừng lại đọc đến +1,2 · bấm mở +1 · lưu +2 · chia sẻ +3   (giảm một nửa sau mỗi 14 ngày)
//        • TÍN HIỆU ÂM: ẩn bài −2 · "không quan tâm chủ đề này" −3                                   (cũng giảm dần)
//   2) Bài gợi ý: điểm = hợp chủ đề + quan hệ với tác giả + ĐỘ THÂN THIẾT với tác giả (server/closeness.ts) + độ mới + tương tác
//      + "đang thịnh hành" − bài đã xem − chủ đề bị né.
//      Sau đó ĐA DẠNG HOÁ (không để cùng một người / chủ đề liền nhau) và CHÈN BÀI KHÁM PHÁ (cứ 7 bài có 1 bài ngoài sở thích, tránh "bong bóng lọc").
//   3) Người mới chưa có sở thích → ưu tiên bài đang thịnh hành (cold start).
//   4) Bạn bè gợi ý: bạn chung + chung sở thích + chung nhóm / trang + cùng nơi sống.

export type InterestProfile = Map<string, number>;

export const W = { declared: 3, reaction: 1, comment: 2, ownPost: 1.5, view: 0.3, dwellMax: 1.2, click: 1, save: 2, share: 3, hide: -2, notInterested: -3 };
const LOOKBACK = { reactions: 200, comments: 100, ownPosts: 50, signals: 500 };
const HALF_LIFE_DAYS = 14;
const DAY = 24 * 3_600_000;

/** Hệ số giảm dần theo tuổi: 1 → 0,5 sau mỗi `halfLifeDays` ngày. */
const decay = (ageMs: number, halfLifeDays = HALF_LIFE_DAYS) => Math.pow(0.5, Math.max(0, ageMs) / (halfLifeDays * DAY));

/** Điểm của một tín hiệu hành vi (chưa giảm dần). */
export function signalWeight(type: string, ms = 0) {
  switch (type) {
    case 'view': return W.view;
    case 'dwell': return Math.min(ms / 10_000, 1) * W.dwellMax;
    case 'click': return W.click;
    case 'save': return W.save;
    case 'share': return W.share;
    case 'hide': return W.hide;
    default: return W.notInterested; // not_interested
  }
}

/** Cộng dồn điểm `weight` cho mọi chủ đề của một bài. */
const add = (profile: InterestProfile, topics: string[] | undefined, weight: number) => {
  for (const topic of topics ?? []) profile.set(topic, (profile.get(topic) ?? 0) + weight);
};

/** Bài cũ vẫn có ích nhưng ít hơn: giảm dần theo tuổi của bài (nửa đời 30 ngày), không dưới 20%. */
const postAgeFactor = (createdAt: Date, now: number) => Math.max(0.2, decay(now - new Date(createdAt).getTime(), 30));

/** Hồ sơ sở thích của một người (điểm chưa chuẩn hoá, có thể âm với chủ đề bị né). Người mới chưa có hoạt động → chỉ có chủ đề đã chọn (hoặc rỗng). */
export async function getInterestProfile(userId: string, declared: string[] = [], now = Date.now()): Promise<InterestProfile> {
  const profile: InterestProfile = new Map();
  add(profile, declared, W.declared);

  const me = new mongoose.Types.ObjectId(userId);
  const [reacted, commentPostIds, own, signals] = await Promise.all([
    PostModel.find({ 'reactions.userId': me, 'topics.0': { $exists: true } }).sort({ createdAt: -1 }).limit(LOOKBACK.reactions).select('topics createdAt').lean(),
    CommentModel.find({ author: me }).sort({ createdAt: -1 }).limit(LOOKBACK.comments).select('post').lean(),
    PostModel.find({ author: me, 'topics.0': { $exists: true } }).sort({ createdAt: -1 }).limit(LOOKBACK.ownPosts).select('topics createdAt').lean(),
    SignalModel.find({ user: me }).sort({ createdAt: -1 }).limit(LOOKBACK.signals).select('type ms topics createdAt').lean(),
  ]);
  const commented = commentPostIds.length ? await PostModel.find({ _id: { $in: commentPostIds.map((c: Doc) => c.post) } }).select('topics createdAt').lean() : [];
  for (const p of reacted) add(profile, p.topics, W.reaction * postAgeFactor(p.createdAt, now));
  for (const p of commented) add(profile, p.topics, W.comment * postAgeFactor(p.createdAt, now));
  for (const p of own) add(profile, p.topics, W.ownPost * postAgeFactor(p.createdAt, now));
  for (const s of signals) add(profile, s.topics, signalWeight(s.type, s.ms) * decay(now - new Date(s.createdAt).getTime()));
  return profile;
}

/** Độ lớn dùng để chuẩn hoá điểm của hồ sơ (điểm tuyệt đối cao nhất; 0 = hồ sơ rỗng). */
const scaleOf = (profile: InterestProfile) => Math.max(0, ...[...profile.values()].map(Math.abs));
/** Điểm hợp chủ đề của một bài (chỉ phần dương, 0..1 cho mỗi chủ đề, cộng các chủ đề của bài). */
const affinity = (topics: string[], profile: InterestProfile, scale: number) => (scale > 0 ? topics.reduce((sum, t) => sum + Math.max(0, profile.get(t) ?? 0) / scale, 0) : 0);
/** Mức "né": các chủ đề của bài mà người xem đã ẩn / bấm không quan tâm (phần âm của hồ sơ). */
const aversion = (topics: string[], profile: InterestProfile, scale: number) => (scale > 0 ? topics.reduce((sum, t) => sum + Math.max(0, -(profile.get(t) ?? 0)) / scale, 0) : 0);

/** Mức hợp sở thích của một danh sách chủ đề (0 = không hợp; mỗi chủ đề góp tối đa 1). Dùng cho Reels. */
export const interestMatch = (topics: string[], profile: InterestProfile) => affinity(topics, profile, scaleOf(profile));

export interface ScoredPost {
  post: Doc;
  score: number;
  /** Các chủ đề của bài trùng với sở thích của người xem (để hiện "Vì bạn quan tâm …"). */
  matchedTopics: string[];
  /** Bài "khám phá": chủ đề ngoài sở thích, chèn vào để người xem gặp nội dung mới. */
  exploration: boolean;
  /** Giải thích bằng lời vì sao bài được gợi ý (hiện ở "Vì sao tôi thấy bài này?"). */
  why: string[];
}

/** Chống spam / nội dung kém chất lượng: mỗi báo cáo đang chờ xử lý trừ 1,5 điểm (tối đa 4); tác giả đăng dồn quá 5 bài trong danh sách ứng viên bị trừ 0,3 điểm cho mỗi bài vượt (tối đa 2). */
const SPAM = { perReport: 1.5, maxReports: 4, freeBurst: 5, perExtra: 0.3, maxBurst: 2 };

const DIVERSITY = { window: 4, sameAuthor: 0.8, sameTopic: 0.25, considered: 40 };
const EXPLORE_EVERY = 7;

/** Đa dạng hoá: lần lượt chọn bài có điểm đã trừ phạt cao nhất; trừ điểm nếu cùng tác giả / cùng chủ đề với vài bài vừa chọn. */
function diversify(sorted: ScoredPost[]): ScoredPost[] {
  const remaining = [...sorted];
  const out: ScoredPost[] = [];
  while (remaining.length) {
    const recent = out.slice(-DIVERSITY.window);
    let bestIndex = 0;
    let best = -Infinity;
    for (let i = 0; i < Math.min(remaining.length, DIVERSITY.considered); i++) {
      const c = remaining[i];
      const author = getId(c.post.author);
      const sameAuthor = recent.filter((r) => getId(r.post.author) === author).length;
      const sameTopic = recent.filter((r) => r.post.topics.some((t: string) => c.post.topics.includes(t))).length;
      const adjusted = c.score - sameAuthor * DIVERSITY.sameAuthor - sameTopic * DIVERSITY.sameTopic;
      if (adjusted > best) {
        best = adjusted;
        bestIndex = i;
      }
    }
    out.push(remaining.splice(bestIndex, 1)[0]);
  }
  return out;
}

/** Cứ mỗi EXPLORE_EVERY vị trí chèn một bài khám phá (điểm cao nhất trong các bài có chủ đề ngoài sở thích), nếu còn. */
function withExploration(list: ScoredPost[], profile: InterestProfile): ScoredPost[] {
  const isNew = (p: ScoredPost) => p.post.topics.length > 0 && p.post.topics.every((t: string) => (profile.get(t) ?? 0) <= 0);
  const explore = list.filter(isNew);
  const main = list.filter((p) => !explore.includes(p));
  const out: ScoredPost[] = [];
  while (main.length || explore.length) {
    const slot = out.length % EXPLORE_EVERY === EXPLORE_EVERY - 1;
    const next = slot && explore.length ? (({ why, ...rest }) => ({ ...rest, exploration: true, why: ['Khám phá chủ đề mới ngoài sở thích của bạn', ...why.filter((w) => w !== 'Gợi ý chung dành cho bạn')] }))(explore.shift()!) : main.length ? main.shift()! : explore.shift()!;
    out.push(next);
  }
  return out;
}

/** Các thành phần điểm của một bài (để giải thích "Vì sao tôi thấy bài này?"). */
interface Parts {
  affinity: number;
  social: number;
  closeness: number; // 0..1: mức thân thiết với người đăng
  recency: number;
  heat: number; // 0..1: độ thịnh hành so với bài thịnh hành nhất
}

/** Diễn giải các thành phần điểm thành tối đa 3 câu tiếng Việt, câu quan trọng nhất trước. */
function explain(matched: string[], parts: Parts): string[] {
  const reasons: string[] = [];
  if (matched.length && parts.affinity > 0) reasons.push(`Bạn quan tâm ${matched.slice(0, 2).map(topicLabel).join(', ')}`);
  if (parts.closeness >= 0.5) reasons.push('Bạn hay tương tác với người đăng');
  else if (parts.social >= 1) reasons.push('Bài của bạn bè');
  else if (parts.social > 0) reasons.push('Bạn đang theo dõi người đăng');
  if (parts.heat >= 0.5) reasons.push('Đang được nhiều người quan tâm');
  if (parts.recency >= 0.7) reasons.push('Bài mới đăng');
  return reasons.length ? reasons.slice(0, 3) : ['Gợi ý chung dành cho bạn'];
}

/** Điểm quan hệ với tác giả bài: bạn bè = 1, người mình theo dõi = 0,7, người lạ = 0. */
function socialPoints(authorId: string, friends: Set<string>, followed: Set<string>) {
  if (friends.has(authorId)) return 1;
  if (followed.has(authorId)) return 0.7;
  return 0;
}

/** Xếp hạng các bài ứng viên cho một người xem: điểm cao trước. */
export async function rankPosts(viewerId: string, candidates: Doc[], declared: string[] = [], now = Date.now()): Promise<ScoredPost[]> {
  const [profile, follows, friends, seenIds, reportRows, closeness] = await Promise.all([
    getInterestProfile(viewerId, declared, now),
    FollowModel.find({ follower: viewerId }).select('following').lean(),
    getFriendIds(viewerId),
    SignalModel.distinct('post', { user: viewerId, type: { $in: ['view', 'dwell'] }, createdAt: { $gte: new Date(now - 2 * DAY) } }),
    ReportModel.aggregate([{ $match: { targetType: 'post', status: 'pending', targetId: { $in: candidates.map(getId) } } }, { $group: { _id: '$targetId', n: { $sum: 1 } } }]),
    getCloseness(viewerId, now),
  ]);
  const reports = new Map<string, number>(reportRows.map((row: { _id: string; n: number }) => [row._id, row.n]));
  const perAuthor = new Map<string, number>();
  for (const p of candidates) perAuthor.set(getId(p.author), (perAuthor.get(getId(p.author)) ?? 0) + 1);
  const followed = new Set(follows.map((f: Doc) => String(f.following)));
  const seen = new Set(seenIds.map(String));
  const scale = scaleOf(profile);
  const coldStart = ![...profile.values()].some((v) => v > 0);

  const heat = (post: Doc) => Math.log1p(post.reactions.length + 2 * post.commentsCount + 3 * post.sharesCount) / (1 + (now - new Date(post.createdAt).getTime()) / DAY);
  const maxHeat = Math.max(0.0001, ...candidates.map(heat));

  const scored = candidates
    .map((post): ScoredPost => {
      const topics: string[] = post.topics;
      const authorId = getId(post.author);
      const ageHours = (now - new Date(post.createdAt).getTime()) / 3_600_000;
      const social = socialPoints(authorId, friends, followed);
      const engagement = Math.log1p(post.reactions.length + 2 * post.commentsCount) / 5;
      const trending = (coldStart ? 3 : 0.8) * (heat(post) / maxHeat);
      const spam = Math.min(SPAM.maxReports, SPAM.perReport * (reports.get(getId(post)) ?? 0)) + Math.min(SPAM.maxBurst, SPAM.perExtra * Math.max(0, (perAuthor.get(authorId) ?? 0) - SPAM.freeBurst));
      const parts: Parts = { affinity: affinity(topics, profile, scale), social, closeness: closenessLevel(closeness, authorId), recency: Math.exp(-ageHours / 48), heat: heat(post) / maxHeat };
      const score = 3 * parts.affinity + 1.5 * social + 1.5 * parts.closeness + 2 * parts.recency + engagement + trending - (seen.has(getId(post)) ? 1.2 : 0) - 2 * aversion(topics, profile, scale) - spam;
      const matchedTopics = topics.filter((t) => (profile.get(t) ?? 0) > 0);
      return { post, score, matchedTopics, exploration: false, why: explain(matchedTopics, parts) };
    })
    .sort((a, b) => b.score - a.score);
  const ordered = diversify(scored);
  return coldStart ? ordered : withExploration(ordered, profile);
}

export interface SuggestedUser {
  user: Doc;
  score: number;
  reasons: string[];
}

/** Gợi ý kết bạn: ưu tiên nhiều bạn chung, rồi chung nhóm / trang, chung sở thích (chủ đề đã chọn + chủ đề các bài họ hay đăng) và cùng nơi sống. */
export async function rankFriendSuggestions(viewerId: string, excludeIds: string[], declared: string[], limit: number): Promise<SuggestedUser[]> {
  const profile = await getInterestProfile(viewerId, declared);
  const max = Math.max(0, ...profile.values());
  const myFriendIds = [...(await getFriendIds(viewerId))];

  // Ứng viên 1: bạn của bạn (đếm số bạn chung). Ứng viên 2: người cùng sở thích đã chọn. Ứng viên 3: người mới tham gia (cho người chưa có gì).
  const excluded = new Set(excludeIds);
  const mutual = new Map<string, number>();
  if (myFriendIds.length) {
    const fof = await FriendshipModel.find({ $or: [{ userA: { $in: myFriendIds } }, { userB: { $in: myFriendIds } }] }).limit(3000).lean();
    const mine = new Set(myFriendIds);
    for (const f of fof) {
      const [a, b] = [String(f.userA), String(f.userB)];
      const other = mine.has(a) ? b : a; // mỗi cạnh có ít nhất một đầu là bạn của mình
      if (!mine.has(other) && !excluded.has(other)) mutual.set(other, (mutual.get(other) ?? 0) + 1);
    }
  }
  const topTopics = [...profile.entries()].filter(([, v]) => v > 0).sort((a, b) => b[1] - a[1]).slice(0, 5).map(([t]) => t);
  // Ứng viên 3: người chung nhóm / chung trang đang theo dõi / cùng nơi sống với mình
  const oid = (id: string) => new mongoose.Types.ObjectId(id);
  const notMe = [...excludeIds, viewerId].map(oid);
  const [myGroups, myPages, me] = await Promise.all([
    GroupMemberModel.find({ user: viewerId, status: 'active' }).select('group').lean(),
    PageFollowModel.find({ user: viewerId }).select('page').lean(),
    UserModel.findById(viewerId).select('location').lean(),
  ]);
  const countShared = async (model: typeof GroupMemberModel, field: 'group' | 'page', ids: unknown[], extra: Record<string, unknown> = {}) => {
    const rows = ids.length ? await model.aggregate([{ $match: { [field]: { $in: ids }, user: { $nin: notMe }, ...extra } }, { $group: { _id: '$user', n: { $sum: 1 } } }, { $sort: { n: -1 } }, { $limit: 100 }]) : [];
    return new Map<string, number>(rows.map((row: { _id: unknown; n: number }) => [String(row._id), row.n]));
  };
  const [sharedGroups, sharedPages, sameCity] = await Promise.all([
    countShared(GroupMemberModel, 'group', myGroups.map((g: Doc) => g.group), { status: 'active' }),
    countShared(PageFollowModel, 'page', myPages.map((p: Doc) => p.page)),
    me?.location ? UserModel.find({ _id: { $nin: excludeIds }, location: new RegExp(`^${escapeRegex(me.location)}$`, 'i') }).select('_id').limit(60).lean() : [],
  ]);
  const cityIds = new Set(sameCity.map((u: Doc) => String(u._id)));

  const [sameInterest, recent] = await Promise.all([
    topTopics.length ? UserModel.find({ _id: { $nin: excludeIds }, interests: { $in: topTopics } }).select('_id').limit(150).lean() : [],
    UserModel.find({ _id: { $nin: excludeIds } }).sort({ joinDate: -1 }).select('_id').limit(60).lean(),
  ]);
  const candidateIds = [...new Set([...mutual.keys(), ...sharedGroups.keys(), ...sharedPages.keys(), ...cityIds, ...sameInterest.map((u: Doc) => String(u._id)), ...recent.map((u: Doc) => String(u._id))])];

  const [users, postTopics] = await Promise.all([
    UserModel.find({ _id: { $in: candidateIds } }),
    PostModel.aggregate([
      { $match: { author: { $in: candidateIds.map((id) => new mongoose.Types.ObjectId(id)) }, kind: { $ne: 'reel' }, 'topics.0': { $exists: true } } },
      { $unwind: '$topics' },
      { $group: { _id: { author: '$author', topic: '$topics' }, n: { $sum: 1 } } },
    ]),
  ]);
  const postedTopics = new Map<string, Map<string, number>>();
  for (const row of postTopics) {
    const author = String(row._id.author);
    postedTopics.set(author, (postedTopics.get(author) ?? new Map()).set(row._id.topic, row.n));
  }

  return users
    .map((user: Doc) => {
      const id = getId(user);
      const posted = postedTopics.get(id) ?? new Map<string, number>();
      const interest = (topic: string) => (user.interests.includes(topic) ? 2 : 0) + Math.min(posted.get(topic) ?? 0, 5) * 0.4;
      const shared = [...profile.keys()].map((t) => ({ t, v: (profile.get(t)! / max) * interest(t) })).filter((s) => s.v > 0).sort((a, b) => b.v - a.v);
      const mutualCount = mutual.get(id) ?? 0;
      const groups = sharedGroups.get(id) ?? 0;
      const pages = sharedPages.get(id) ?? 0;
      const sameLocation = cityIds.has(id);
      const reasons = [
        ...(mutualCount ? [`${mutualCount} bạn chung`] : []),
        ...(groups ? [`${groups} nhóm chung`] : []),
        ...(pages ? [`${pages} trang cùng theo dõi`] : []),
        ...(shared.length ? [`Cùng quan tâm: ${shared.slice(0, 2).map((s) => topicLabel(s.t)).join(', ')}`] : []),
        ...(sameLocation ? [`Cùng sống ở ${me!.location}`] : []),
      ];
      return { user, score: 4 * mutualCount + 1.5 * groups + pages + 1.2 * Number(sameLocation) + 2 * shared.reduce((sum, s) => sum + s.v, 0), reasons };
    })
    .sort((a, b) => b.score - a.score || new Date(b.user.joinDate).getTime() - new Date(a.user.joinDate).getTime())
    .slice(0, limit);
}

export interface SuggestedItem {
  item: Doc;
  score: number;
  reasons: string[];
}

/** Điểm + lý do chung cho gợi ý nhóm / trang: hợp chủ đề, số bạn bè đã tham gia / theo dõi, độ phổ biến. */
function scoreCommunity(topics: string[], profile: InterestProfile, scale: number, friendCount: number, size: number, friendNoun: string): { score: number; reasons: string[] } {
  const matched = topics.filter((t) => (profile.get(t) ?? 0) > 0);
  const reasons = [...(matched.length ? [`Cùng quan tâm: ${matched.slice(0, 2).map(topicLabel).join(', ')}`] : []), ...(friendCount ? [`${friendCount} bạn bè ${friendNoun}`] : [])];
  return { score: 3 * affinity(topics, profile, scale) + 0.6 * Math.min(friendCount, 5) + 0.15 * Math.log1p(size), reasons };
}

/** Nhóm gợi ý cho một người: nhóm chưa tham gia (kể cả đang chờ duyệt thì loại), xếp theo hợp sở thích + bạn bè đã tham gia + độ phổ biến. */
export async function rankGroups(viewerId: string, declared: string[], limit: number): Promise<SuggestedItem[]> {
  const [profile, joined, friendIds] = await Promise.all([getInterestProfile(viewerId, declared), GroupMemberModel.find({ user: viewerId }).select('group').lean(), getFriendIds(viewerId)]);
  const candidates = await GroupModel.find({ _id: { $nin: joined.map((m: Doc) => m.group) } }).sort({ membersCount: -1 }).limit(200);
  const friendCounts = new Map<string, number>();
  if (friendIds.size && candidates.length) {
    const rows = await GroupMemberModel.aggregate([
      { $match: { group: { $in: candidates.map((g: Doc) => g._id) }, user: { $in: [...friendIds].map((id) => new mongoose.Types.ObjectId(id)) }, status: 'active' } },
      { $group: { _id: '$group', n: { $sum: 1 } } },
    ]);
    for (const r of rows) friendCounts.set(String(r._id), r.n);
  }
  const scale = scaleOf(profile);
  return candidates
    .map((item: Doc) => ({ item, ...scoreCommunity(item.topics, profile, scale, friendCounts.get(getId(item)) ?? 0, item.membersCount, 'đã tham gia') }))
    .sort((a: SuggestedItem, b: SuggestedItem) => b.score - a.score)
    .slice(0, limit);
}

/** Trang gợi ý: trang chưa theo dõi / không quản trị, xếp như nhóm (bạn bè đang theo dõi thay cho bạn bè đã tham gia). */
export async function rankPages(viewerId: string, declared: string[], limit: number): Promise<SuggestedItem[]> {
  const [profile, followed, friendIds] = await Promise.all([getInterestProfile(viewerId, declared), PageFollowModel.find({ user: viewerId }).select('page').lean(), getFriendIds(viewerId)]);
  const candidates = await PageModel.find({ _id: { $nin: followed.map((f: Doc) => f.page) }, owner: { $ne: viewerId }, admins: { $ne: viewerId } }).sort({ followersCount: -1 }).limit(200);
  const friendCounts = new Map<string, number>();
  if (friendIds.size && candidates.length) {
    const rows = await PageFollowModel.aggregate([
      { $match: { page: { $in: candidates.map((p: Doc) => p._id) }, user: { $in: [...friendIds].map((id) => new mongoose.Types.ObjectId(id)) } } },
      { $group: { _id: '$page', n: { $sum: 1 } } },
    ]);
    for (const r of rows) friendCounts.set(String(r._id), r.n);
  }
  const scale = scaleOf(profile);
  return candidates
    .map((item: Doc) => ({ item, ...scoreCommunity(item.topics, profile, scale, friendCounts.get(getId(item)) ?? 0, item.followersCount, 'đang theo dõi') }))
    .sort((a: SuggestedItem, b: SuggestedItem) => b.score - a.score)
    .slice(0, limit);
}
