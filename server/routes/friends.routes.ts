import { Router } from 'express';
import { FriendRequestModel } from '../models/FriendRequest';
import { FriendshipModel } from '../models/Friendship';
import { FollowModel } from '../models/Follow';
import { UserModel } from '../models/User';
import { createNotification } from '../createNotification';
import { requireAuth } from '../jwtAuth';
import { validate, sendFriendRequestSchema } from '../validation';
import { friendRequestToJson, userToJson, Doc } from '../formatResponse';
import { emitToUser } from '../socketServer';
import { isBlockedBetween, getBlockedIds, getFriendIds } from '../privacyRules';
import { rankFriendSuggestions } from '../recommend';
import { getCloseness } from '../closeness';

// API bạn bè (/api/friends): danh sách bạn, gợi ý kết bạn, gửi / chấp nhận (chấp nhận = tự động theo dõi nhau) / từ chối / huỷ lời mời, huỷ kết bạn.

export const friendsRouter = Router();
friendsRouter.use(requireAuth);

/** Lấy danh sách bạn bè của một người */
async function getFriendList(userId: string) {
  const friendships = await FriendshipModel.find({ $or: [{ userA: userId }, { userB: userId }] }).populate(['userA', 'userB']);
  const friends = friendships.map((f: Doc) => userToJson(f.userA.id === userId ? f.userB : f.userA));
  return friends.filter((friend) => friend !== null); // bỏ tài khoản không còn tồn tại
}

/** Tìm lời mời kết bạn liên quan tới người dùng */
async function findRequestOfUser(id: string, userId: string, role: 'sender' | 'receiver') {
  const request = await FriendRequestModel.findById(id);
  return request && request[role].toString() === userId ? request : null;
}

/** Lấy danh sách bạn bè của mình: người thân thiết hơn (hay tương tác gần đây) đứng trước. */
friendsRouter.get('/', async (req, res) => {
  const [friends, closeness] = await Promise.all([getFriendList(req.userId), getCloseness(req.userId)]);
  const pointsOf = (friend: { id: string }) => closeness.get(friend.id) || 0;
  res.json({ friends: [...friends].sort((a, b) => pointsOf(b) - pointsOf(a)) });
});

/** Lấy danh sách bạn bè của người khác */
friendsRouter.get('/of/:userId', async (req, res) => {
  res.json({ friends: await getFriendList(req.params.userId) });
});

/** Gợi ý kết bạn */
friendsRouter.get('/suggestions', async (req, res) => {
  const me = req.userId;
  const [friendIds, blockedIds, pending] = await Promise.all([
    getFriendIds(me),
    getBlockedIds(me),
    FriendRequestModel.find({ $or: [{ sender: me }, { receiver: me }] }),
  ]);
  const pendingIds = pending.map((r: Doc) => (r.sender.toString() === me ? r.receiver : r.sender).toString());
  const excludeIds = [me, ...friendIds, ...blockedIds, ...pendingIds];
  // Xếp theo điểm chung: bạn chung + chung sở thích (xem server/recommend.ts); mỗi người kèm lý do gợi ý
  const mine = await UserModel.findById(me).select('interests');
  const ranked = await rankFriendSuggestions(me, excludeIds, mine?.interests ?? [], Math.min(Number(req.query.limit) || 12, 30));
  res.json({ users: ranked.map(({ user, reasons }) => ({ ...userToJson(user), suggestionReasons: reasons })) });
});

/** Lấy lời mời kết bạn đã nhận */
friendsRouter.get('/requests', async (req, res) => {
  const requests = await FriendRequestModel.find({ receiver: req.userId }).populate('sender');
  res.json({ requests: requests.map((r: Doc) => friendRequestToJson(r)) });
});

/** Lấy lời mời kết bạn đã gửi */
friendsRouter.get('/requests/sent', async (req, res) => {
  const requests = await FriendRequestModel.find({ sender: req.userId }).populate(['sender', 'receiver']);
  res.json({ requests: requests.map((r: Doc) => friendRequestToJson(r)) });
});

/** Gửi lời mời kết bạn */
friendsRouter.post('/requests', validate(sendFriendRequestSchema), async (req, res) => {
  const me = req.userId;
  const { targetUserId } = req.body;
  if (targetUserId === me) return res.status(400).json({ error: 'Không thể gửi lời mời cho chính mình.' });
  if (!(await UserModel.exists({ _id: targetUserId }))) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
  if (await isBlockedBetween(me, targetUserId)) return res.status(403).json({ error: 'Không thể gửi lời mời kết bạn cho người dùng này.' });
  if ((await getFriendIds(me)).has(targetUserId)) return res.status(409).json({ error: 'Hai bạn đã là bạn bè.' });
  if (await FriendRequestModel.exists({ sender: me, receiver: targetUserId })) return res.status(409).json({ error: 'Đã gửi lời mời trước đó.' });
  if (await FriendRequestModel.exists({ sender: targetUserId, receiver: me })) return res.status(409).json({ error: 'Người này đã gửi lời mời cho bạn, hãy vào mục Lời mời để chấp nhận.' });

  const request = await FriendRequestModel.create({ sender: me, receiver: targetUserId });
  await request.populate('sender');
  await createNotification({ user: targetUserId, actor: me, type: 'friend_request', content: 'đã gửi cho bạn một lời mời kết bạn.', targetId: me, targetType: 'profile' });
  res.json({ request: friendRequestToJson(request) });
});

/** Chấp nhận lời mời kết bạn */
friendsRouter.post('/requests/:id/accept', async (req, res) => {
  const request = await findRequestOfUser(req.params.id, req.userId, 'receiver');
  if (!request) return res.status(404).json({ error: 'Không tìm thấy lời mời.' });

  // Xoá lời mời TRƯỚC bằng thao tác nguyên tử: nếu bấm chấp nhận 2 lần cùng lúc thì chỉ một lần thắng, không tạo quan hệ bạn bè trùng
  if (!(await FriendRequestModel.findOneAndDelete({ _id: request._id }))) return res.status(404).json({ error: 'Không tìm thấy lời mời.' });
  const senderId = request.sender.toString();
  await FriendshipModel.create({ userA: req.userId, userB: senderId });
  // Kết bạn thì tự động theo dõi nhau (hai chiều, không tạo trùng nếu đã theo dõi từ trước)
  await Promise.all([[req.userId, senderId], [senderId, req.userId]].map(([follower, following]) => FollowModel.updateOne({ follower, following }, { $setOnInsert: { follower, following } }, { upsert: true })));
  await createNotification({ user: senderId, actor: req.userId, type: 'friend_accept', content: 'đã chấp nhận lời mời kết bạn của bạn.', targetId: req.userId, targetType: 'profile' });
  res.json({ ok: true });
});

/** Từ chối lời mời kết bạn */
friendsRouter.post('/requests/:id/reject', async (req, res) => {
  const request = await findRequestOfUser(req.params.id, req.userId, 'receiver');
  if (!request) return res.status(404).json({ error: 'Không tìm thấy lời mời.' });
  await request.deleteOne();
  res.json({ ok: true });
  emitToUser(request.sender.toString(), 'friend-request:rejected', { requestId: request.id });
});

/** Huỷ lời mời kết bạn đã gửi */
friendsRouter.delete('/requests/:id', async (req, res) => {
  const request = await findRequestOfUser(req.params.id, req.userId, 'sender');
  if (!request) return res.status(404).json({ error: 'Không tìm thấy lời mời.' });
  await request.deleteOne();
  res.json({ ok: true });
  emitToUser(request.receiver.toString(), 'friend-request:cancelled', { requestId: request.id });
});

/** Huỷ kết bạn */
friendsRouter.delete('/:userId', async (req, res) => {
  const me = req.userId;
  const other = req.params.userId;
  await FriendshipModel.deleteOne({ $or: [{ userA: me, userB: other }, { userA: other, userB: me }] });
  res.json({ ok: true });
  emitToUser(other, 'friend:removed', { userId: me });
});
