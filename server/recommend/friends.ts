import mongoose from 'mongoose';
import { FriendshipModel } from '../models/Friendship';
import { GroupMemberModel } from '../models/GroupMember';
import { PageFollowModel } from '../models/PageFollow';
import { PostModel } from '../models/Post';
import { UserModel } from '../models/User';
import { getFriendIds } from '../rules/privacyRules';
import { topicLabel } from '../utils/topics';
import { Doc, getId } from '../format';
import { escapeRegex } from '../utils/regex';
import { addTo, toCountMap } from '../utils/counting';
import { getInterestProfile, InterestProfile } from './profile';

// GỢI Ý KẾT BẠN. Làm 3 bước (xem hàm rankFriendSuggestions ở cuối file):
//   1. Tìm ứng viên: bạn của bạn, người chung nhóm, chung trang đang theo dõi, cùng nơi sống, cùng sở thích, người mới tham gia.
//   2. Chấm điểm:    4 × số bạn chung + 1,5 × số nhóm chung + số trang chung + 1,2 (cùng nơi sống) + 2 × mức chung sở thích.
//   3. Xếp điểm cao trước, kèm lý do để giao diện giải thích ("3 bạn chung", "Cùng sống ở Đà Nẵng"...).

const POINTS = { mutualFriend: 4, sharedGroup: 1.5, sharedPage: 1, sameLocation: 1.2, sharedInterest: 2 };

/** Số bản ghi tối đa lấy từ DB cho mỗi nguồn ứng viên (để luôn nhanh). */
const LIMITS = { friendships: 3000, community: 100, location: 60, interest: 150, newcomers: 60 };

interface SuggestedUser {
  user: Doc;
  score: number;
  reasons: string[];
}

function toObjectIds(ids: string[]) {
  return ids.map((id) => new mongoose.Types.ObjectId(id));
}

// ---------- Bước 1: tìm ứng viên ----------

/** Số bạn chung với từng người chưa là bạn: đi qua các quan hệ bạn bè của bạn mình và đếm "người còn lại". */
async function countMutualFriends(friendIds: Set<string>, excludedIds: string[]) {
  const friends = [...friendIds];
  const friendships = await FriendshipModel.find({ $or: [{ userA: { $in: friends } }, { userB: { $in: friends } }] })
    .limit(LIMITS.friendships)
    .lean();

  const counts = new Map<string, number>();
  for (const { userA, userB } of friendships) {
    // Trong hai người, ít nhất một người là bạn mình → lấy người kia
    const otherId = friendIds.has(String(userA)) ? String(userB) : String(userA);
    if (!friendIds.has(otherId) && !excludedIds.includes(otherId)) addTo(counts, otherId, 1);
  }
  return counts;
}

/** Số nhóm chung với từng người. */
async function countSharedGroups(viewerId: string, excludedIds: string[]) {
  const mine = await GroupMemberModel.find({ user: viewerId, status: 'active' }).select('group').lean();
  const myGroupIds = mine.map((member: Doc) => member.group);
  const rows = await GroupMemberModel.aggregate([
    { $match: { group: { $in: myGroupIds }, status: 'active', user: { $nin: toObjectIds(excludedIds) } } },
    { $group: { _id: '$user', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: LIMITS.community },
  ]);
  return toCountMap(rows);
}

/** Số trang cùng theo dõi với từng người. */
async function countSharedPages(viewerId: string, excludedIds: string[]) {
  const mine = await PageFollowModel.find({ user: viewerId }).select('page').lean();
  const myPageIds = mine.map((follow: Doc) => follow.page);
  const rows = await PageFollowModel.aggregate([
    { $match: { page: { $in: myPageIds }, user: { $nin: toObjectIds(excludedIds) } } },
    { $group: { _id: '$user', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: LIMITS.community },
  ]);
  return toCountMap(rows);
}

/** Id những người khớp điều kiện (người mới tham gia trước), trừ những người phải loại. */
async function findUserIds(condition: Record<string, unknown>, excludedIds: string[], limit: number): Promise<string[]> {
  const users = await UserModel.find({ ...condition, _id: { $nin: excludedIds } })
    .sort({ joinDate: -1 })
    .limit(limit)
    .select('_id')
    .lean();
  return users.map(getId);
}

/** Id những người cùng nơi sống (không phân biệt hoa thường). Mình chưa điền nơi sống thì không có ai. */
async function findNeighborIds(location: string | undefined, excludedIds: string[]) {
  if (!location) return [];
  const sameLocation = new RegExp(`^${escapeRegex(location)}$`, 'i');
  return findUserIds({ location: sameLocation }, excludedIds, LIMITS.location);
}

/** Tối đa `limit` chủ đề được nhiều điểm nhất trong hồ sơ sở thích. */
function favoriteTopics(profile: InterestProfile, limit: number) {
  const liked = [...profile].filter(([, points]) => points > 0);
  liked.sort((a, b) => b[1] - a[1]);
  return liked.slice(0, limit).map(([topic]) => topic);
}

/** Mỗi người hay đăng bài về chủ đề gì: id người → (chủ đề → số bài). */
async function countPostedTopics(userIds: string[]) {
  const rows: { _id: { author: unknown; topic: string }; count: number }[] = await PostModel.aggregate([
    { $match: { author: { $in: toObjectIds(userIds) }, kind: { $ne: 'reel' }, 'topics.0': { $exists: true } } },
    { $unwind: '$topics' }, // bài có 2 chủ đề → tách thành 2 dòng để đếm riêng
    { $group: { _id: { author: '$author', topic: '$topics' }, count: { $sum: 1 } } },
  ]);
  const byUser = new Map<string, Map<string, number>>();
  for (const { _id, count } of rows) {
    const userId = String(_id.author);
    const topics = byUser.get(userId) ?? new Map<string, number>();
    topics.set(_id.topic, count);
    byUser.set(userId, topics);
  }
  return byUser;
}

/** Những điểm chung giữa mình và các ứng viên, lấy một lần cho cả danh sách. */
interface CommonGround {
  myProfile: InterestProfile;
  myLocation?: string;
  mutualFriends: Map<string, number>;
  sharedGroups: Map<string, number>;
  sharedPages: Map<string, number>;
  neighborIds: string[];
  postedTopics: Map<string, Map<string, number>>;
}

async function findCandidates(viewerId: string, excludedIds: string[], declared: string[]) {
  const [myProfile, friendIds, me] = await Promise.all([
    getInterestProfile(viewerId, declared),
    getFriendIds(viewerId),
    UserModel.findById(viewerId).select('location').lean(),
  ]);
  const myLocation: string | undefined = me?.location;

  const [mutualFriends, sharedGroups, sharedPages, neighborIds, sameInterestIds, newcomerIds] = await Promise.all([
    countMutualFriends(friendIds, excludedIds),
    countSharedGroups(viewerId, excludedIds),
    countSharedPages(viewerId, excludedIds),
    findNeighborIds(myLocation, excludedIds),
    findUserIds({ interests: { $in: favoriteTopics(myProfile, 5) } }, excludedIds, LIMITS.interest),
    findUserIds({}, excludedIds, LIMITS.newcomers), // để người chưa có bạn nào vẫn có gợi ý
  ]);

  // Set bỏ các id trùng nhau (một người có thể xuất hiện ở nhiều nguồn)
  const candidateIds = new Set([
    ...mutualFriends.keys(),
    ...sharedGroups.keys(),
    ...sharedPages.keys(),
    ...neighborIds,
    ...sameInterestIds,
    ...newcomerIds,
  ]);
  const [users, postedTopics] = await Promise.all([
    UserModel.find({ _id: { $in: [...candidateIds] } }),
    countPostedTopics([...candidateIds]),
  ]);

  const common: CommonGround = { myProfile, myLocation, mutualFriends, sharedGroups, sharedPages, neighborIds, postedTopics };
  return { users, common };
}

// ---------- Bước 2: chấm điểm ----------

/**
 * Các chủ đề hai người cùng quan tâm, hợp nhất trước. Điểm mỗi chủ đề = mức mình thích (0..1) × mức họ quan tâm
 * (họ tự chọn chủ đề đó: 2 điểm; mỗi bài họ đăng về chủ đề đó: 0,4 điểm, tính tối đa 5 bài).
 */
function sharedInterests(myProfile: InterestProfile, theirChosenTopics: string[], theirPosts?: Map<string, number>) {
  const maxPoints = Math.max(0, ...myProfile.values());
  const shared: { topic: string; points: number }[] = [];
  for (const [topic, myPoints] of myProfile) {
    if (myPoints <= 0) continue;
    const chosenPoints = theirChosenTopics.includes(topic) ? 2 : 0;
    const postedPoints = 0.4 * Math.min(theirPosts?.get(topic) ?? 0, 5);
    const points = (myPoints / maxPoints) * (chosenPoints + postedPoints);
    if (points > 0) shared.push({ topic, points });
  }
  return shared.sort((a, b) => b.points - a.points);
}

function scoreUser(user: Doc, common: CommonGround): SuggestedUser {
  const id = getId(user);
  const reasons: string[] = [];
  let score = 0;

  const mutualCount = common.mutualFriends.get(id) ?? 0;
  if (mutualCount > 0) {
    score += POINTS.mutualFriend * mutualCount;
    reasons.push(`${mutualCount} bạn chung`);
  }

  const groupCount = common.sharedGroups.get(id) ?? 0;
  if (groupCount > 0) {
    score += POINTS.sharedGroup * groupCount;
    reasons.push(`${groupCount} nhóm chung`);
  }

  const pageCount = common.sharedPages.get(id) ?? 0;
  if (pageCount > 0) {
    score += POINTS.sharedPage * pageCount;
    reasons.push(`${pageCount} trang cùng theo dõi`);
  }

  const interests = sharedInterests(common.myProfile, user.interests, common.postedTopics.get(id));
  if (interests.length > 0) {
    for (const { points } of interests) score += POINTS.sharedInterest * points;
    const topTwo = interests.slice(0, 2).map(({ topic }) => topicLabel(topic));
    reasons.push(`Cùng quan tâm: ${topTwo.join(', ')}`);
  }

  if (common.neighborIds.includes(id)) {
    score += POINTS.sameLocation;
    reasons.push(`Cùng sống ở ${common.myLocation}`);
  }

  return { user, score, reasons };
}

// ---------- Bước 3: xếp hạng ----------

/** Điểm cao trước; bằng điểm thì người mới tham gia trước. */
function compareSuggestions(a: SuggestedUser, b: SuggestedUser) {
  if (a.score !== b.score) return b.score - a.score;
  return new Date(b.user.joinDate).getTime() - new Date(a.user.joinDate).getTime();
}

/** `excludedIds`: những người không gợi ý (chính mình, đã là bạn, đã gửi lời mời, bị chặn...). `declared`: chủ đề mình tự chọn. */
export async function rankFriendSuggestions(viewerId: string, excludedIds: string[], declared: string[], limit: number) {
  const { users, common } = await findCandidates(viewerId, [...excludedIds, viewerId], declared);
  const suggestions: SuggestedUser[] = users.map((user: Doc) => scoreUser(user, common));
  return suggestions.sort(compareSuggestions).slice(0, limit);
}
