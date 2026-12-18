import { Router } from 'express';
import { FriendRequestModel } from '../../models/FriendRequest';
import { FriendshipModel } from '../../models/Friendship';
import { UserModel } from '../../models/User';
import { getId, userToJson, Doc } from '../../format';
import { emitToUser } from '../../socketServer';
import { getBlockedIds, getFriendIds } from '../../rules/privacyRules';
import { rankFriendSuggestions } from '../../recommend';
import { getCloseness } from '../../recommend/closeness';

// Danh sách bạn bè, gợi ý kết bạn, huỷ kết bạn.

export const friendListRouter = Router();

/** Bạn bè của một người, trừ những người có id trong `hiddenIds`. */
async function getFriendList(userId: string, hiddenIds = new Set<string>()) {
  const friendships = await FriendshipModel.find({ $or: [{ userA: userId }, { userB: userId }] }).populate(['userA', 'userB']);
  // Mỗi quan hệ lưu 2 người (A, B) → lấy "người còn lại". Tài khoản đã bị xoá thì userToJson trả về null → bỏ qua.
  const friends = friendships.map((friendship: Doc) => {
    const isUserA = friendship.userA?.id === userId;
    return userToJson(isUserA ? friendship.userB : friendship.userA);
  });
  return friends.filter((friend) => friend !== null).filter((friend) => !hiddenIds.has(friend.id));
}

/** Bạn bè của mình: người thân thiết hơn (hay tương tác gần đây) đứng trước. */
friendListRouter.get('/', async (req, res) => {
  const [friends, closeness] = await Promise.all([getFriendList(req.userId), getCloseness(req.userId)]);
  const pointsOf = (friend: { id: string }) => closeness.get(friend.id) ?? 0;
  friends.sort((a, b) => pointsOf(b) - pointsOf(a));
  res.json({ friends });
});

/** Bạn bè của người khác. Có quan hệ chặn với mình → 404 như trang cá nhân; trong danh sách cũng ẩn những người đó. */
friendListRouter.get('/of/:userId', async (req, res) => {
  const { userId } = req.params;
  const [exists, blockedIds] = await Promise.all([UserModel.exists({ _id: userId }), getBlockedIds(req.userId)]);
  if (!exists || blockedIds.has(userId)) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
  res.json({ friends: await getFriendList(userId, blockedIds) });
});

/** Gợi ý kết bạn, mỗi người kèm lý do (cách chấm điểm: server/recommend/friends.ts). */
friendListRouter.get('/suggestions', async (req, res) => {
  const me = req.userId;
  const [user, friendIds, blockedIds, requests] = await Promise.all([
    UserModel.findById(me).select('interests'),
    getFriendIds(me),
    getBlockedIds(me),
    FriendRequestModel.find({ $or: [{ sender: me }, { receiver: me }] }),
  ]);
  // Đang có lời mời (gửi đi hoặc nhận về) thì không cần gợi ý nữa. Thêm cả hai đầu của lời mời: một trong hai là chính mình.
  const requestedIds = requests.flatMap((request: Doc) => [getId(request.sender), getId(request.receiver)]);
  const excludedIds = [me, ...friendIds, ...blockedIds, ...requestedIds];

  const limit = Math.min(Number(req.query.limit) || 12, 30);
  const suggestions = await rankFriendSuggestions(me, excludedIds, user?.interests ?? [], limit);
  res.json({ users: suggestions.map((item) => ({ ...userToJson(item.user), suggestionReasons: item.reasons })) });
});

/** Huỷ kết bạn. */
friendListRouter.delete('/:userId', async (req, res) => {
  const me = req.userId;
  const friendId = req.params.userId;
  await FriendshipModel.deleteOne({
    $or: [
      { userA: me, userB: friendId },
      { userA: friendId, userB: me },
    ],
  });
  res.json({ ok: true });
  emitToUser(friendId, 'friend:removed', { userId: me });
});
