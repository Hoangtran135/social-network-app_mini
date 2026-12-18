import { GroupModel } from '../../models/Group';
import { GroupMemberModel } from '../../models/GroupMember';
import { groupToJson, getId, Doc } from '../../format';
import { SearchContext } from './context';
import { bestFirst, countBy, MAX_CANDIDATES, POINTS, pointsPerPerson, Ranked, textMatchScore } from './ranking';

function scoreGroup(group: Doc, friendCount: number, context: SearchContext): Ranked<ReturnType<typeof groupToJson>> {
  const membership = context.memberships.get(getId(group));
  const reasons: string[] = [];
  let score = textMatchScore(group.name, context.query) + Math.log1p(group.membersCount);
  if (group.privacy === 'public') score += 5;

  if (membership?.status === 'active') {
    score += POINTS.myGroup;
    reasons.push('Nhóm của bạn');
  } else if (membership?.status === 'pending') {
    score += POINTS.pendingGroup;
    reasons.push('Đã gửi yêu cầu tham gia');
  }
  if (friendCount > 0) {
    score += pointsPerPerson(friendCount, POINTS.perFriendInGroup);
    reasons.push(`${friendCount} bạn bè đã tham gia`);
  }
  return { item: groupToJson(group, membership), score, reasons };
}

/** Tìm nhóm. Nhóm công khai khớp cả tên lẫn mô tả; nhóm riêng tư chỉ khớp theo TÊN (không để lộ mô tả của nhóm kín). */
export async function findGroups(context: SearchContext) {
  const matchesQuery = { $or: [{ name: context.regex }, { privacy: 'public', description: context.regex }] };
  const myGroupIds = [...context.memberships.keys()];
  const [myGroups, otherGroups] = await Promise.all([
    GroupModel.find({ ...matchesQuery, _id: { $in: myGroupIds } }),
    GroupModel.find({ ...matchesQuery, _id: { $nin: myGroupIds } })
      .sort({ membersCount: -1 })
      .limit(MAX_CANDIDATES),
  ]);
  const groups: Doc[] = [...myGroups, ...otherGroups];

  // Đếm số bạn bè trong từng nhóm
  const friendMembers = await GroupMemberModel.find({
    group: { $in: groups.map((group) => group._id) },
    user: { $in: [...context.friendIds] },
    status: 'active',
  }).select('group');
  const friendCounts = countBy(friendMembers, 'group');

  const ranked = groups.map((group) => scoreGroup(group, friendCounts.get(getId(group)) ?? 0, context));
  return ranked.sort(bestFirst);
}
