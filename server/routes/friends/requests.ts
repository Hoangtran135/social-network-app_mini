import { Router } from 'express';
import { FriendRequestModel } from '../../models/FriendRequest';
import { FriendshipModel } from '../../models/Friendship';
import { FollowModel } from '../../models/Follow';
import { UserModel } from '../../models/User';
import { createNotification } from '../../services/createNotification';
import { validate, sendFriendRequestSchema } from '../../validation';
import { friendRequestToJson, getId, Doc } from '../../format';
import { emitToUser } from '../../socketServer';
import { isBlockedBetween, getFriendIds } from '../../rules/privacyRules';

// Lời mời kết bạn (/api/friends/requests): gửi, xem, chấp nhận, từ chối, huỷ.

export const friendRequestsRouter = Router();

const REQUEST_NOT_FOUND = 'Không tìm thấy lời mời.';

/** Tìm lời mời theo id; chỉ trả về nếu mình đúng là người gửi (hoặc người nhận) của lời mời đó. */
async function findMyRequest(requestId: string, userId: string, myRole: 'sender' | 'receiver') {
  const request = await FriendRequestModel.findById(requestId);
  if (!request || getId(request[myRole]) !== userId) return null;
  return request;
}

/** Lời mời đã nhận. */
friendRequestsRouter.get('/', async (req, res) => {
  const requests = await FriendRequestModel.find({ receiver: req.userId }).populate('sender');
  res.json({ requests: requests.map((request: Doc) => friendRequestToJson(request)) });
});

/** Lời mời đã gửi. */
friendRequestsRouter.get('/sent', async (req, res) => {
  const requests = await FriendRequestModel.find({ sender: req.userId }).populate(['sender', 'receiver']);
  res.json({ requests: requests.map((request: Doc) => friendRequestToJson(request)) });
});

/** Lý do không gửi được lời mời (mã lỗi + câu báo), hoặc null nếu gửi được. */
async function whyCannotRequest(me: string, targetId: string) {
  if (targetId === me) return { status: 400, error: 'Không thể gửi lời mời cho chính mình.' };
  if (!(await UserModel.exists({ _id: targetId }))) return { status: 404, error: 'Không tìm thấy người dùng.' };
  if (await isBlockedBetween(me, targetId)) {
    return { status: 403, error: 'Không thể gửi lời mời kết bạn cho người dùng này.' };
  }
  const myFriendIds = await getFriendIds(me);
  if (myFriendIds.has(targetId)) return { status: 409, error: 'Hai bạn đã là bạn bè.' };
  if (await FriendRequestModel.exists({ sender: me, receiver: targetId })) {
    return { status: 409, error: 'Đã gửi lời mời trước đó.' };
  }
  if (await FriendRequestModel.exists({ sender: targetId, receiver: me })) {
    return { status: 409, error: 'Người này đã gửi lời mời cho bạn, hãy vào mục Lời mời để chấp nhận.' };
  }
  return null;
}

/** Gửi lời mời kết bạn. */
friendRequestsRouter.post('/', validate(sendFriendRequestSchema), async (req, res) => {
  const me = req.userId;
  const { targetUserId } = req.body;
  const problem = await whyCannotRequest(me, targetUserId);
  if (problem) return res.status(problem.status).json({ error: problem.error });

  const request = await FriendRequestModel.create({ sender: me, receiver: targetUserId });
  await request.populate('sender');
  await createNotification({
    user: targetUserId,
    actor: me,
    type: 'friend_request',
    content: 'đã gửi cho bạn một lời mời kết bạn.',
    targetId: me,
    targetType: 'profile',
  });
  res.json({ request: friendRequestToJson(request) });
});

/** A theo dõi B. upsert: chưa theo dõi thì tạo, đã theo dõi từ trước thì thôi (không tạo trùng). */
function followIfNeeded(follower: string, following: string) {
  const follow = { follower, following };
  return FollowModel.updateOne(follow, { $setOnInsert: follow }, { upsert: true });
}

/** Chấp nhận lời mời: thành bạn bè và tự động theo dõi nhau. */
friendRequestsRouter.post('/:id/accept', async (req, res) => {
  const me = req.userId;
  const request = await findMyRequest(req.params.id, me, 'receiver');
  if (!request) return res.status(404).json({ error: REQUEST_NOT_FOUND });

  // Xoá lời mời TRƯỚC: nếu bấm chấp nhận 2 lần cùng lúc thì chỉ một lần xoá được → không tạo quan hệ bạn bè trùng
  const removed = await FriendRequestModel.findOneAndDelete({ _id: request._id });
  if (!removed) return res.status(404).json({ error: REQUEST_NOT_FOUND });

  // Hai người lỡ mời nhau cùng lúc thì có 2 lời mời ngược chiều: xoá luôn cái còn lại, và không kết bạn lần thứ hai
  const senderId = getId(request.sender);
  await FriendRequestModel.deleteOne({ sender: me, receiver: senderId });
  const myFriendIds = await getFriendIds(me);
  if (!myFriendIds.has(senderId)) await FriendshipModel.create({ userA: me, userB: senderId });
  await Promise.all([followIfNeeded(me, senderId), followIfNeeded(senderId, me)]);

  await createNotification({
    user: senderId,
    actor: me,
    type: 'friend_accept',
    content: 'đã chấp nhận lời mời kết bạn của bạn.',
    targetId: me,
    targetType: 'profile',
  });
  res.json({ ok: true });
});

/** Từ chối lời mời đã nhận. */
friendRequestsRouter.post('/:id/reject', async (req, res) => {
  const request = await findMyRequest(req.params.id, req.userId, 'receiver');
  if (!request) return res.status(404).json({ error: REQUEST_NOT_FOUND });
  await request.deleteOne();
  res.json({ ok: true });
  emitToUser(getId(request.sender), 'friend-request:rejected', { requestId: request.id });
});

/** Huỷ lời mời mình đã gửi. */
friendRequestsRouter.delete('/:id', async (req, res) => {
  const request = await findMyRequest(req.params.id, req.userId, 'sender');
  if (!request) return res.status(404).json({ error: REQUEST_NOT_FOUND });
  await request.deleteOne();
  res.json({ ok: true });
  emitToUser(getId(request.receiver), 'friend-request:cancelled', { requestId: request.id });
});
