import { Router } from 'express';
import { FollowModel } from '../../models/Follow';
import { UserModel } from '../../models/User';
import { createNotification } from '../../services/createNotification';
import { getId, userToJson, Doc } from '../../format';
import { isBlockedBetween, getBlockedIds } from '../../rules/privacyRules';

// Theo dõi một người: không cần họ đồng ý như kết bạn; bài công khai của họ được ưu tiên trên bảng tin của mình.

export const userFollowRouter = Router();

const USER_NOT_FOUND = 'Không tìm thấy người dùng.';
function countFollowers(userId: string) {
  return FollowModel.countDocuments({ following: userId });
}

/** Những người mình đang theo dõi (trừ người có quan hệ chặn). */
userFollowRouter.get('/me/following', async (req, res) => {
  const [follows, blockedIds] = await Promise.all([
    FollowModel.find({ follower: req.userId }).sort({ createdAt: -1 }).populate('following'),
    getBlockedIds(req.userId),
  ]);
  const followed = follows.map((follow: Doc) => follow.following).filter(Boolean); // bỏ tài khoản đã bị xoá
  const visible = followed.filter((user: Doc) => !blockedIds.has(getId(user)));
  res.json({ users: visible.map(userToJson) });
});

/** Số người theo dõi / đang theo dõi của một người, và mình có đang theo dõi họ không. */
userFollowRouter.get('/:id/follow-stats', async (req, res) => {
  const targetId = req.params.id;
  const exists = await UserModel.exists({ _id: targetId });
  if (!exists || (await isBlockedBetween(req.userId, targetId))) return res.status(404).json({ error: USER_NOT_FOUND });
  const [followersCount, followingCount, myFollow] = await Promise.all([
    countFollowers(targetId),
    FollowModel.countDocuments({ follower: targetId }),
    FollowModel.exists({ follower: req.userId, following: targetId }),
  ]);
  res.json({ followersCount, followingCount, isFollowing: !!myFollow });
});

/** Theo dõi. Bấm nhiều lần vẫn chỉ tính một, và chỉ lần đầu mới gửi thông báo. */
userFollowRouter.post('/:id/follow', async (req, res) => {
  const me = req.userId;
  const targetId = req.params.id;
  if (targetId === me) return res.status(400).json({ error: 'Không thể tự theo dõi chính mình.' });
  if (!(await UserModel.exists({ _id: targetId }))) return res.status(404).json({ error: USER_NOT_FOUND });
  if (await isBlockedBetween(me, targetId)) return res.status(403).json({ error: 'Không thể theo dõi người dùng này.' });

  const follow = { follower: me, following: targetId };
  const result = await FollowModel.updateOne(follow, { $setOnInsert: follow }, { upsert: true });
  const isNewFollow = result.upsertedCount === 1;
  if (isNewFollow) {
    await createNotification({
      user: targetId,
      actor: me,
      type: 'system',
      content: 'đã bắt đầu theo dõi bạn.',
      targetId: me,
      targetType: 'profile',
    });
  }
  res.json({ ok: true, isFollowing: true, followersCount: await countFollowers(targetId) });
});

/** Bỏ theo dõi. */
userFollowRouter.delete('/:id/follow', async (req, res) => {
  const targetId = req.params.id;
  await FollowModel.deleteOne({ follower: req.userId, following: targetId });
  res.json({ ok: true, isFollowing: false, followersCount: await countFollowers(targetId) });
});
