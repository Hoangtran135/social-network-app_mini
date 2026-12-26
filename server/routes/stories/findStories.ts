import { FollowModel } from '../../models/Follow';
import { StoryModel } from '../../models/Story';
import { getId, Doc } from '../../format';
import { getFriendAndBlockedIds } from '../../rules/privacyRules';

// LẤY STORY CHO THANH STORY Ở TRANG CHỦ.
// Hệ thống có thể có hàng nghìn story còn hạn, mỗi story vài chục người xem. Nạp hết thì rất tốn RAM, nên:
//   - lọc quyền xem ngay trong truy vấn và giới hạn số story: story của mình, của người quen (bạn bè, đang theo dõi), rồi story công khai khác
//   - không nạp hồ sơ ai ở bước này; route chỉ nạp (POPULATE_STORY) cho các story của trang đang tải
//   - danh sách người xem / người thả cảm xúc chỉ lấy đủ cho story của mình; story của người khác chỉ cần biết mình đã xem, đã thả gì chưa

const MAX_CLOSE_STORIES = 200;
const MAX_OTHER_STORIES = 100;
const STORY_FIELDS = { user: 1, type: 1, privacy: 1, mediaUrl: 1, textContent: 1, backgroundGradient: 1, createdAt: 1, expiresAt: 1 };

export const POPULATE_STORY = [{ path: 'user' }, { path: 'viewers.user' }, { path: 'reactions.user' }];

/** Điều kiện story còn hạn. */
export function notExpired() {
  return { expiresAt: { $gt: new Date() } };
}

/** Các story còn hạn mà `me` được xem (chưa xếp thứ tự). */
export async function findVisibleStories(me: string): Promise<Doc[]> {
  const [{ friendIds, blockedIds }, follows] = await Promise.all([
    getFriendAndBlockedIds(me),
    FollowModel.find({ follower: me }).select('following'),
  ]);
  const friends = [...friendIds].filter((id) => !blockedIds.has(id));
  const following = follows.map((follow: Doc) => getId(follow.following)).filter((id) => id !== me && !blockedIds.has(id));
  const notClose = { $nin: [me, ...friends, ...following, ...blockedIds] };

  const onlyMyEntry = { $elemMatch: { user: me } };
  const findOthers = (condition: object, limit: number) =>
    StoryModel.find({ ...notExpired(), ...condition })
      .select({ ...STORY_FIELDS, viewers: onlyMyEntry, reactions: onlyMyEntry })
      .sort({ createdAt: -1 })
      .limit(limit);

  const [mine, close, others] = await Promise.all([
    StoryModel.find({ ...notExpired(), user: me }).sort({ createdAt: -1 }),
    findOthers({ $or: [{ user: { $in: friends } }, { user: { $in: following }, privacy: { $ne: 'friends' } }] }, MAX_CLOSE_STORIES),
    findOthers({ user: notClose, privacy: { $ne: 'friends' } }, MAX_OTHER_STORIES),
  ]);
  return [...mine, ...close, ...others];
}
