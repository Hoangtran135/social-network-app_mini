import { Router } from 'express';
import { UserModel } from '../../models/User';
import { FriendRequestModel } from '../../models/FriendRequest';
import { FriendshipModel } from '../../models/Friendship';
import { FollowModel } from '../../models/Follow';
import { userToJson, meToJson } from '../../format';

// Chặn người dùng: hai bên không còn thấy bài viết, hồ sơ của nhau và không nhắn tin được cho nhau.

export const userBlockRouter = Router();

/** Những người mình đã chặn. */
userBlockRouter.get('/me/blocked', async (req, res) => {
  const me = await UserModel.findById(req.userId).populate('blockedUsers');
  res.json({ users: (me?.blockedUsers ?? []).map(userToJson) });
});

/** Chặn: đồng thời huỷ kết bạn, xoá lời mời kết bạn và huỷ theo dõi ở cả hai chiều. */
userBlockRouter.post('/:id/block', async (req, res) => {
  const me = req.userId;
  const target = req.params.id;
  if (target === me) return res.status(400).json({ error: 'Không thể tự chặn chính mình.' });
  if (!(await UserModel.exists({ _id: target }))) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });

  /** Điều kiện "quan hệ giữa hai người, theo chiều nào cũng được". */
  const betweenUs = (fieldA: string, fieldB: string) => ({
    $or: [
      { [fieldA]: me, [fieldB]: target },
      { [fieldA]: target, [fieldB]: me },
    ],
  });
  const [user] = await Promise.all([
    UserModel.findByIdAndUpdate(me, { $addToSet: { blockedUsers: target } }, { returnDocument: 'after' }),
    FriendshipModel.deleteOne(betweenUs('userA', 'userB')),
    FriendRequestModel.deleteMany(betweenUs('sender', 'receiver')),
    FollowModel.deleteMany(betweenUs('follower', 'following')),
  ]);
  res.json({ user: meToJson(user) });
});

/** Bỏ chặn (không tự kết bạn / theo dõi lại). */
userBlockRouter.delete('/:id/block', async (req, res) => {
  const unblock = { $pull: { blockedUsers: req.params.id } };
  const user = await UserModel.findByIdAndUpdate(req.userId, unblock, { returnDocument: 'after' });
  res.json({ user: meToJson(user) });
});
