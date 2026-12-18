import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { UserModel } from '../../models/User';
import { PostModel } from '../../models/Post';
import { createToken } from '../../jwtAuth';
import { disconnectUser } from '../../socketServer';
import { validate, updateProfileSchema, changePasswordSchema } from '../../validation';
import { userToJson, meToJson, postToJson, Doc } from '../../format';
import {
  isBlockedBetween,
  getBlockedIds,
  getFriendAndBlockedIds,
  visibleToViewerFilter,
} from '../../rules/privacyRules';
import { pageParams } from '../../utils/pagination';
import { containsRegex } from '../../utils/regex';
import { POPULATE } from '../posts/helpers';

// Hồ sơ người dùng: tìm người, xem, sửa, bài viết trên trang cá nhân, đổi mật khẩu.

export const userProfileRouter = Router();

const USER_NOT_FOUND = 'Không tìm thấy người dùng.';

/** Tìm người dùng theo tên / username bằng ?q= (không tìm theo email vì riêng tư); ?online=true: chỉ người đang online. */
userProfileRouter.get('/', async (req, res) => {
  const query = String(req.query.q || '').trim();
  const blockedIds = await getBlockedIds(req.userId);
  const filter: Record<string, unknown> = { _id: { $nin: [...blockedIds] } };
  if (query) filter.$or = [{ name: containsRegex(query) }, { username: containsRegex(query) }];
  if (req.query.online === 'true') filter.isOnline = true;

  const { limit, skip } = pageParams(req.query, 60);
  const [users, total] = await Promise.all([
    UserModel.find(filter).sort({ joinDate: -1 }).skip(skip).limit(limit),
    UserModel.countDocuments(filter),
  ]);
  res.json({ users: users.map(userToJson), total });
});

/** Xem hồ sơ của một người. */
userProfileRouter.get('/:id', async (req, res) => {
  const user = await UserModel.findById(req.params.id);
  if (!user || (await isBlockedBetween(req.userId, req.params.id))) return res.status(404).json({ error: USER_NOT_FOUND });
  res.json({ user: userToJson(user) });
});

/**
 * Bài viết trên trang cá nhân: bài họ đăng + bài người khác đăng lên tường họ, chỉ những bài mình được xem
 * (không gồm bài nhóm, bài của trang, reel, bài mình đã ẩn). Bài ghim đứng đầu, rồi mới nhất trước.
 */
userProfileRouter.get('/:id/posts', async (req, res) => {
  const me = req.userId;
  const ownerId = req.params.id;
  const { friendIds, blockedIds } = await getFriendAndBlockedIds(me);
  const ownerExists = await UserModel.exists({ _id: ownerId });
  if (!ownerExists || blockedIds.has(ownerId)) return res.status(404).json({ error: USER_NOT_FOUND });

  const onThisProfile = {
    $or: [{ author: ownerId }, { wallOwner: ownerId }],
    group: null,
    page: null,
    kind: { $ne: 'reel' },
    hiddenBy: { $ne: me },
  };
  const filter = { $and: [onThisProfile, visibleToViewerFilter(me, friendIds, blockedIds)] };
  const { limit, skip } = pageParams(req.query, 20);
  const [posts, total] = await Promise.all([
    PostModel.find(filter).sort({ pinned: -1, createdAt: -1 }).limit(limit).skip(skip).populate(POPULATE),
    PostModel.countDocuments(filter),
  ]);
  res.json({ posts: posts.map((post: Doc) => postToJson(post, me)), total });
});

/** Sửa hồ sơ của mình. */
userProfileRouter.patch('/me', validate(updateProfileSchema), async (req, res) => {
  const { socialLinks, ...changes } = req.body;
  // Mỗi mạng xã hội ghi vào một ô riêng ("socialLinks.facebook"), để gửi lên một link không làm mất các link còn lại
  for (const [platform, link] of Object.entries(socialLinks ?? {})) {
    changes[`socialLinks.${platform}`] = link;
  }
  const user = await UserModel.findByIdAndUpdate(req.userId, changes, { returnDocument: 'after' });
  res.json({ user: meToJson(user) });
});

/** Đổi mật khẩu: mọi thiết bị khác bị đăng xuất; trả về token mới để thiết bị đang dùng không bị đăng xuất. */
userProfileRouter.patch('/me/password', validate(changePasswordSchema), async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await UserModel.findById(req.userId);
  if (!user || !(await bcrypt.compare(currentPassword, user.passwordHash))) {
    return res.status(400).json({ error: 'Mật khẩu hiện tại không chính xác.' });
  }
  user.passwordHash = await bcrypt.hash(newPassword, 10);
  user.tokenVersion = (user.tokenVersion ?? 0) + 1; // token cũ mang số version cũ → hết dùng được
  await user.save();
  disconnectUser(user.id);
  res.json({ ok: true, token: createToken(user.id, user.tokenVersion) });
});
