import mongoose from 'mongoose';
import { GroupModel } from '../models/Group';
import { GroupMemberModel } from '../models/GroupMember';
import { PageModel } from '../models/Page';
import { PageFollowModel } from '../models/PageFollow';
import { getFriendIds } from '../rules/privacyRules';
import { topicLabel } from '../utils/topics';
import { Doc, getId } from '../format';
import { toCountMap } from '../utils/counting';
import { getInterestProfile, InterestProfile, interestMatch, likedTopics } from './profile';

// GỢI Ý NHÓM VÀ TRANG: hợp sở thích + bạn bè đã tham gia / theo dõi + độ đông.
//   điểm = 3 × hợp chủ đề + 0,6 × số bạn bè ở đó (tính tối đa 5) + 0,15 × log(số thành viên)

const MAX_CANDIDATES = 200; // chỉ xét 200 nhóm / trang đông nhất
const MAX_FRIENDS_COUNTED = 5;

interface SuggestedItem {
  item: Doc;
  score: number;
  reasons: string[];
}

/** Chấm điểm một nhóm / trang. `friendAction`: "đã tham gia" hoặc "đang theo dõi", để viết câu lý do. */
function scoreCommunity(item: Doc, size: number, profile: InterestProfile, friendCount: number, friendAction: string): SuggestedItem {
  const matchedTopics = likedTopics(item.topics, profile);
  const reasons: string[] = [];
  if (matchedTopics.length > 0) reasons.push(`Cùng quan tâm: ${matchedTopics.slice(0, 2).map(topicLabel).join(', ')}`);
  if (friendCount > 0) reasons.push(`${friendCount} bạn bè ${friendAction}`);

  const interestPoints = 3 * interestMatch(item.topics, profile);
  const friendPoints = 0.6 * Math.min(friendCount, MAX_FRIENDS_COUNTED);
  const sizePoints = 0.15 * Math.log1p(size);
  return { item, score: interestPoints + friendPoints + sizePoints, reasons };
}

function bestFirst(a: SuggestedItem, b: SuggestedItem) {
  return b.score - a.score;
}

function toObjectIds(ids: Set<string>) {
  return [...ids].map((id) => new mongoose.Types.ObjectId(id));
}

/** Nhóm gợi ý: những nhóm mình chưa tham gia và cũng chưa gửi yêu cầu. */
export async function rankGroups(viewerId: string, declared: string[], limit: number): Promise<SuggestedItem[]> {
  const [profile, friendIds, myMemberships] = await Promise.all([
    getInterestProfile(viewerId, declared),
    getFriendIds(viewerId),
    GroupMemberModel.find({ user: viewerId }).select('group').lean(),
  ]);
  const groups = await GroupModel.find({ _id: { $nin: myMemberships.map((member: Doc) => member.group) } })
    .sort({ membersCount: -1 })
    .limit(MAX_CANDIDATES);

  // Đếm số bạn bè trong từng nhóm
  const rows = await GroupMemberModel.aggregate([
    { $match: { group: { $in: groups.map((group: Doc) => group._id) }, user: { $in: toObjectIds(friendIds) }, status: 'active' } },
    { $group: { _id: '$group', count: { $sum: 1 } } },
  ]);
  const friendCounts = toCountMap(rows);

  const suggestions: SuggestedItem[] = groups.map((group: Doc) =>
    scoreCommunity(group, group.membersCount, profile, friendCounts.get(getId(group)) ?? 0, 'đã tham gia')
  );
  return suggestions.sort(bestFirst).slice(0, limit);
}

/** Trang gợi ý: những trang mình chưa theo dõi và không quản trị. */
export async function rankPages(viewerId: string, declared: string[], limit: number): Promise<SuggestedItem[]> {
  const [profile, friendIds, myFollows] = await Promise.all([
    getInterestProfile(viewerId, declared),
    getFriendIds(viewerId),
    PageFollowModel.find({ user: viewerId }).select('page').lean(),
  ]);
  const pages = await PageModel.find({
    _id: { $nin: myFollows.map((follow: Doc) => follow.page) },
    owner: { $ne: viewerId },
    admins: { $ne: viewerId },
    editors: { $ne: viewerId },
    moderators: { $ne: viewerId },
  })
    .sort({ followersCount: -1 })
    .limit(MAX_CANDIDATES);

  // Đếm số bạn bè đang theo dõi từng trang
  const rows = await PageFollowModel.aggregate([
    { $match: { page: { $in: pages.map((page: Doc) => page._id) }, user: { $in: toObjectIds(friendIds) } } },
    { $group: { _id: '$page', count: { $sum: 1 } } },
  ]);
  const friendCounts = toCountMap(rows);

  const suggestions: SuggestedItem[] = pages.map((page: Doc) =>
    scoreCommunity(page, page.followersCount, profile, friendCounts.get(getId(page)) ?? 0, 'đang theo dõi')
  );
  return suggestions.sort(bestFirst).slice(0, limit);
}
