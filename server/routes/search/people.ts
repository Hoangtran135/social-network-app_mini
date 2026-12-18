import { FriendshipModel } from '../../models/Friendship';
import { UserModel } from '../../models/User';
import { userToJson, getId, Doc } from '../../format';
import { addTo } from '../../utils/counting';
import { SearchContext } from './context';
import { bestFirst, MAX_CANDIDATES, POINTS, pointsPerPerson, Ranked, textMatchScore } from './ranking';

/** Số bạn chung của từng ứng viên = số bạn của mình cũng là bạn của người đó. */
async function countMutualFriends(context: SearchContext, candidateIds: unknown[]) {
  const friends = [...context.friendIds];
  const friendships = await FriendshipModel.find({
    $or: [
      { userA: { $in: candidateIds }, userB: { $in: friends } },
      { userA: { $in: friends }, userB: { $in: candidateIds } },
    ],
  });
  const counts = new Map<string, number>();
  for (const friendship of friendships) {
    const userA = getId(friendship.userA);
    const userB = getId(friendship.userB);
    const candidateId = context.friendIds.has(userA) ? userB : userA;
    addTo(counts, candidateId, 1);
  }
  return counts;
}

function scorePerson(user: Doc, mutualCount: number, context: SearchContext): Ranked<ReturnType<typeof userToJson>> {
  const id = getId(user);
  const isFriend = context.friendIds.has(id);
  const reasons: string[] = [];
  let score = Math.max(textMatchScore(user.name, context.query), textMatchScore(user.username, context.query));
  if (user.isOnline) score += 3;

  if (isFriend) {
    score += POINTS.friend;
    reasons.push('Bạn bè');
  } else if (context.followingIds.has(id)) {
    score += POINTS.following;
    reasons.push('Đang theo dõi');
  }
  if (mutualCount > 0 && !isFriend) {
    score += pointsPerPerson(mutualCount, POINTS.perMutualFriend);
    reasons.push(`${mutualCount} bạn chung`);
  }
  return { item: userToJson(user), score, reasons };
}

/**
 * Tìm người theo tên / username (không theo email vì là thông tin riêng tư), trừ bản thân và người bị chặn.
 * Người quen (bạn bè, đang theo dõi) luôn được xét đủ; người lạ thì lấy tối đa 300, ưu tiên người đang online và mới tham gia.
 */
export async function findPeople(context: SearchContext) {
  const matchesQuery = { $or: [{ name: context.regex }, { username: context.regex }] };
  const excludedIds = [...context.blockedIds, context.me];
  const knownIds = [...context.friendIds, ...context.followingIds];
  const [knownPeople, strangers] = await Promise.all([
    UserModel.find({ ...matchesQuery, _id: { $in: knownIds, $nin: excludedIds } }),
    UserModel.find({ ...matchesQuery, _id: { $nin: [...excludedIds, ...knownIds] } })
      .sort({ isOnline: -1, joinDate: -1 })
      .limit(MAX_CANDIDATES),
  ]);
  const users: Doc[] = [...knownPeople, ...strangers];

  const candidateIds = users.map((user) => user._id);
  const mutualCounts = await countMutualFriends(context, candidateIds);
  const ranked = users.map((user) => scorePerson(user, mutualCounts.get(getId(user)) ?? 0, context));
  return ranked.sort(bestFirst);
}
