import { FollowModel } from '../models/Follow';
import { PageFollowModel } from '../models/PageFollow';
import { GroupMemberModel } from '../models/GroupMember';
import { SignalModel } from '../models/Signal';
import { ReportModel } from '../models/Report';
import { getFriendIds } from '../rules/privacyRules';
import { topicLabel } from '../utils/topics';
import { Doc, getId } from '../format';
import { addTo, toCountMap } from '../utils/counting';
import { arrangePosts } from './arrange';
import { Closeness, closenessLevel, getCloseness } from './closeness';
import { DAY_MS, dislikeMatch, getInterestProfile, InterestProfile, interestMatch, likedTopics } from './profile';

// CHẤM ĐIỂM BÀI VIẾT cho bảng tin trang chủ. Bài nào điểm cao thì lên trước:
//
//   điểm = 3 × hợp sở thích + 1,5 × quan hệ với người đăng + 1,5 × độ thân thiết + 2 × độ mới + tương tác + thịnh hành
//          + 1 × ngẫu nhiên − 1,2 (nếu đã xem) − 1,5 (nếu là bài của chính mình) − 2 × mức né chủ đề − điểm phạt spam
//
// Phần "ngẫu nhiên" làm bảng tin đổi thứ tự theo thời gian (trộn bài bạn bè / người theo dõi / theo sở thích),
// nhưng giữ nguyên trong cùng một giờ để cuộn tải thêm trang không bị trùng hay sót bài.
//
// Mỗi thành phần (trừ tương tác, spam) nằm trong khoảng 0..1 nên các hệ số 3, 1,5, 2... chính là mức quan trọng của nó.

const IMPORTANCE = {
  interest: 3,
  relation: 1.5,
  closeness: 1.5,
  freshness: 2,
  trending: 0.8,
  trendingForNewcomer: 3, // người mới chưa có sở thích gì → dựa nhiều vào bài đang thịnh hành
  alreadySeen: 1.2,
  dislike: 2,
  random: 1,
  ownPost: 1.5, // bài của chính mình chỉ thỉnh thoảng hiện lại (bài vừa đăng thì giao diện đã tự đưa lên đầu)
};

/** Chống spam: mỗi báo cáo đang chờ xử lý trừ 1,5 điểm (tối đa 4); ai đăng dồn quá 5 bài thì mỗi bài vượt trừ 0,3 điểm (tối đa 2). */
const SPAM = { perReport: 1.5, maxFromReports: 4, freePosts: 5, perExtraPost: 0.3, maxFromExtraPosts: 2 };

const SEEN_DAYS = 2; // bài đã xem trong 2 ngày qua thì cho xuống dưới
const FRESHNESS_HOURS = 48;

export interface ScoredPost {
  post: Doc;
  score: number;
  /** Các chủ đề của bài trùng với sở thích của người xem (để hiện "Vì bạn quan tâm …"). */
  matchedTopics: string[];
  /** Bài "khám phá": chủ đề ngoài sở thích, xen vào để người xem gặp nội dung mới. */
  exploration: boolean;
  /** Giải thích bằng lời vì sao bài được gợi ý. */
  why: string[];
  /** Bài đến từ đâu, để giao diện hiện mỗi loại một kiểu (xem feedSource). */
  source: FeedSource;
}

/**
 * Nguồn của bài trên bảng tin: own = bài của mình, friend = bạn bè, following = người mình theo dõi,
 * page = trang mình theo dõi, group = nhóm mình tham gia, interest = người lạ nhưng đúng chủ đề quan tâm, suggested = gợi ý chung.
 */
export type FeedSource = 'own' | 'friend' | 'following' | 'page' | 'group' | 'interest' | 'suggested';

/** Mọi thứ cần biết để chấm điểm, lấy một lần cho cả danh sách. */
interface ScoringData {
  viewerId: string;
  now: number;
  profile: InterestProfile;
  isNewcomer: boolean; // chưa có chủ đề nào yêu thích
  friendIds: Set<string>;
  followingIds: Set<string>;
  followedPageIds: Set<string>;
  joinedGroupIds: Set<string>;
  closeness: Closeness;
  seenPostIds: Set<string>;
  reportCounts: Map<string, number>; // bài → số báo cáo đang chờ xử lý
  postsPerAuthor: Map<string, number>; // người đăng → số bài trong danh sách đang xét
  maxHeat: number; // độ thịnh hành của bài thịnh hành nhất
}

/** Độ "nóng" của bài: nhiều tương tác và càng mới thì càng nóng. Math.log1p làm số lớn tăng chậm lại (1000 like không hơn 100 like gấp 10 lần). */
function heatOf(post: Doc, now: number) {
  const interactions = post.reactions.length + 2 * post.commentsCount + 3 * post.sharesCount;
  const ageDays = (now - new Date(post.createdAt).getTime()) / DAY_MS;
  return Math.log1p(interactions) / (1 + ageDays);
}

async function loadScoringData(viewerId: string, posts: Doc[], declaredTopics: string[], now: number): Promise<ScoringData> {
  const recently = new Date(now - SEEN_DAYS * DAY_MS);
  const [profile, friendIds, follows, pageFollows, memberships, closeness, seenPostIds, reportRows] = await Promise.all([
    getInterestProfile(viewerId, declaredTopics, now),
    getFriendIds(viewerId),
    FollowModel.find({ follower: viewerId }).select('following').lean(),
    PageFollowModel.find({ user: viewerId }).select('page').lean(),
    GroupMemberModel.find({ user: viewerId, status: 'active' }).select('group').lean(),
    getCloseness(viewerId, now),
    SignalModel.distinct('post', { user: viewerId, type: { $in: ['view', 'dwell'] }, createdAt: { $gte: recently } }),
    ReportModel.aggregate([
      { $match: { targetType: 'post', status: 'pending', targetId: { $in: posts.map(getId) } } },
      { $group: { _id: '$targetId', count: { $sum: 1 } } },
    ]),
  ]);

  const postsPerAuthor = new Map<string, number>();
  let maxHeat = 0.0001; // khác 0 để không bao giờ chia cho 0
  for (const post of posts) {
    addTo(postsPerAuthor, getId(post.author), 1);
    maxHeat = Math.max(maxHeat, heatOf(post, now));
  }

  return {
    viewerId,
    now,
    profile,
    isNewcomer: ![...profile.values()].some((points) => points > 0),
    friendIds,
    followingIds: new Set(follows.map((follow: Doc) => String(follow.following))),
    followedPageIds: new Set(pageFollows.map((follow: Doc) => String(follow.page))),
    joinedGroupIds: new Set(memberships.map((member: Doc) => String(member.group))),
    closeness,
    seenPostIds: new Set(seenPostIds.map(String)),
    reportCounts: toCountMap(reportRows),
    postsPerAuthor,
    maxHeat,
  };
}

/**
 * Số "ngẫu nhiên" trong khoảng 0..1 cho một bài với một người xem, không đổi trong cùng một giờ
 * (băm chuỗi người xem + bài + giờ hiện tại thành một số). Nhờ vậy tải trang 2, 3... vẫn khớp thứ tự với trang 1.
 */
export function shuffleValue(viewerId: string, postId: string, now: number) {
  const hour = Math.floor(now / 3_600_000);
  const text = `${viewerId}:${postId}:${hour}`;
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = (Math.imul(hash, 31) + text.charCodeAt(i)) >>> 0; // >>> 0: giữ trong phạm vi số nguyên không âm 32 bit
  }
  // Trộn bit lần cuối (bước "fmix" của MurmurHash): chỉ đổi 1 ký tự (vd giờ 8 → 9) cũng ra số khác hẳn
  hash = Math.imul(hash ^ (hash >>> 16), 0x85ebca6b) >>> 0;
  hash = Math.imul(hash ^ (hash >>> 13), 0xc2b2ae35) >>> 0;
  hash = (hash ^ (hash >>> 16)) >>> 0;
  return hash / 0xffffffff;
}

/** Bài này đến từ quan hệ nào của người xem (chưa xét sở thích). */
function circleSource(post: Doc, data: ScoringData): FeedSource | undefined {
  const authorId = getId(post.author);
  if (post.page && data.followedPageIds.has(getId(post.page))) return 'page';
  if (post.group && data.joinedGroupIds.has(getId(post.group))) return 'group';
  if (authorId === data.viewerId) return 'own';
  if (data.friendIds.has(authorId)) return 'friend';
  if (data.followingIds.has(authorId)) return 'following';
  return undefined;
}

/** Điểm quan hệ: bạn bè = 1, người / trang mình theo dõi = 0,7, nhóm mình tham gia = 0,6, còn lại (kể cả bài của mình) = 0. */
const RELATION_POINTS: Partial<Record<FeedSource, number>> = { friend: 1, following: 0.7, page: 0.7, group: 0.6 };

function spamPenalty(post: Doc, data: ScoringData) {
  const reports = data.reportCounts.get(getId(post)) ?? 0;
  const postCount = data.postsPerAuthor.get(getId(post.author)) ?? 0;
  const extraPosts = Math.max(0, postCount - SPAM.freePosts);
  const fromReports = Math.min(SPAM.maxFromReports, SPAM.perReport * reports);
  const fromExtraPosts = Math.min(SPAM.maxFromExtraPosts, SPAM.perExtraPost * extraPosts);
  return fromReports + fromExtraPosts;
}

/** Các thành phần điểm (đều trong khoảng 0..1, riêng interest có thể hơn 1 khi bài trùng nhiều chủ đề). */
interface ScoreParts {
  interest: number;
  relation: number;
  closeness: number;
  freshness: number;
  heat: number;
}

/** Câu giải thích cho từng nguồn bài. */
const SOURCE_REASONS: Partial<Record<FeedSource, string>> = {
  own: 'Bài của bạn',
  friend: 'Bài của bạn bè',
  following: 'Bạn đang theo dõi người đăng',
  page: 'Bạn đang theo dõi trang này',
  group: 'Bài trong nhóm bạn đã tham gia',
};

/** Đổi nguồn bài và các thành phần điểm thành tối đa 3 câu tiếng Việt, câu quan trọng nhất trước. */
function explain(source: FeedSource, matchedTopics: string[], parts: ScoreParts): string[] {
  const reasons: string[] = [];
  const sourceReason = SOURCE_REASONS[source];
  if (sourceReason) reasons.push(sourceReason);
  if (matchedTopics.length > 0) reasons.push(`Bạn quan tâm ${matchedTopics.slice(0, 2).map(topicLabel).join(', ')}`);
  if (parts.closeness >= 0.5 && source !== 'own') reasons.push('Bạn hay tương tác với người đăng');

  if (parts.heat >= 0.5) reasons.push('Đang được nhiều người quan tâm');
  if (parts.freshness >= 0.7) reasons.push('Bài mới đăng');

  if (reasons.length === 0) return ['Gợi ý chung dành cho bạn'];
  return reasons.slice(0, 3);
}

function scorePost(post: Doc, data: ScoringData): ScoredPost {
  const authorId = getId(post.author);
  const ageHours = (data.now - new Date(post.createdAt).getTime()) / 3_600_000;
  const circle = circleSource(post, data);
  const parts: ScoreParts = {
    interest: interestMatch(post.topics, data.profile),
    relation: circle ? (RELATION_POINTS[circle] ?? 0) : 0,
    closeness: closenessLevel(data.closeness, authorId),
    freshness: Math.exp(-ageHours / FRESHNESS_HOURS), // vừa đăng = 1, giảm dần về 0
    heat: heatOf(post, data.now) / data.maxHeat,
  };
  const engagement = Math.log1p(post.reactions.length + 2 * post.commentsCount) / 5;
  const trendingImportance = data.isNewcomer ? IMPORTANCE.trendingForNewcomer : IMPORTANCE.trending;
  const seenPenalty = data.seenPostIds.has(getId(post)) ? IMPORTANCE.alreadySeen : 0;

  const score =
    IMPORTANCE.interest * parts.interest +
    IMPORTANCE.relation * parts.relation +
    IMPORTANCE.closeness * parts.closeness +
    IMPORTANCE.freshness * parts.freshness +
    trendingImportance * parts.heat +
    IMPORTANCE.random * shuffleValue(data.viewerId, getId(post), data.now) +
    engagement -
    seenPenalty -
    (authorId === data.viewerId ? IMPORTANCE.ownPost : 0) -
    IMPORTANCE.dislike * dislikeMatch(post.topics, data.profile) -
    spamPenalty(post, data);

  const matchedTopics = likedTopics(post.topics, data.profile);
  let source: FeedSource = circle ?? 'suggested';
  if (!circle && matchedTopics.length > 0) source = 'interest';
  return { post, score, matchedTopics, exploration: false, why: explain(source, matchedTopics, parts), source };
}

/** Xếp hạng các bài cho một người xem: chấm điểm từng bài, xếp điểm cao trước, rồi sắp lại cho đa dạng. */
export async function rankPosts(viewerId: string, posts: Doc[], declaredTopics: string[] = [], now = Date.now()): Promise<ScoredPost[]> {
  const data = await loadScoringData(viewerId, posts, declaredTopics, now);
  const scored = posts.map((post) => scorePost(post, data));
  scored.sort((a, b) => b.score - a.score);
  return arrangePosts(scored, data.profile, data.isNewcomer);
}
