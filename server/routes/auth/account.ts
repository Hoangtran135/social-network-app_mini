import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { UserModel } from '../../models/User';
import { createToken, requireAuth, BANNED_MESSAGE } from '../../jwtAuth';
import { siteOrigin } from '../../utils/origins';
import { escapeRegex } from '../../utils/regex';
import { isConnected } from '../../socketServer';
import { meToJson } from '../../format';
import { validate, registerSchema, loginSchema } from '../../validation';
import { sendVerificationLink } from './verifyEmail';

// Đăng ký, đăng nhập, đăng xuất, lấy thông tin của mình.

export const accountRouter = Router();

/** Đăng ký tài khoản: tạo xong thì đăng nhập luôn (trả về token) và gửi email xác minh. */
accountRouter.post('/register', validate(registerSchema), async (req, res) => {
  const { name, username, email, password, interests = [], purposes = [], location } = req.body;

  // Username không phân biệt hoa thường: đã có "hoang" thì không tạo được "Hoang" (tránh giả danh)
  const sameUsername = new RegExp(`^${escapeRegex(username)}$`, 'i');
  const taken = await UserModel.exists({ $or: [{ email: email.toLowerCase() }, { username: sameUsername }] });
  if (taken) return res.status(409).json({ error: 'Email hoặc username đã được sử dụng.' });

  const user = await UserModel.create({
    name,
    username,
    email,
    passwordHash: await bcrypt.hash(password, 10), // không bao giờ lưu mật khẩu gốc
    avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=${encodeURIComponent(name)}`,
    bio: 'Thành viên mới của mạng xã hội 👋',
    interests: [...new Set<string>(interests)], // Set bỏ các lựa chọn trùng nhau
    purposes: [...new Set<string>(purposes)],
    location,
    isOnline: true,
    emailVerified: false,
  });
  await sendVerificationLink(user, siteOrigin(req));
  res.json({ token: createToken(user.id), user: meToJson(user) });
});

/** Đăng nhập. Sai email hay sai mật khẩu đều báo một câu như nhau, để người lạ không dò được email nào có tài khoản. */
accountRouter.post('/login', validate(loginSchema), async (req, res) => {
  const { email, password } = req.body;
  const user = await UserModel.findOne({ email: email.toLowerCase() });
  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    return res.status(401).json({ error: 'Email hoặc mật khẩu không chính xác.' });
  }
  if (user.banned) {
    const error = user.banReason ? `${BANNED_MESSAGE} Lý do: ${user.banReason}` : BANNED_MESSAGE;
    return res.status(403).json({ error, code: 'banned' });
  }
  user.isOnline = true;
  user.lastActive = undefined;
  await user.save();
  res.json({ token: createToken(user.id, user.tokenVersion), user: meToJson(user) });
});

/** Đăng xuất. Nếu còn kết nối realtime (đang mở ở thiết bị khác) thì để socketServer tự báo offline khi kết nối cuối cùng đóng. */
accountRouter.post('/logout', requireAuth, async (req, res) => {
  if (!isConnected(req.userId)) {
    await UserModel.findByIdAndUpdate(req.userId, { isOnline: false, lastActive: new Date() });
  }
  res.json({ ok: true });
});

/** Thông tin của người đang đăng nhập. */
accountRouter.get('/me', requireAuth, async (req, res) => {
  const user = await UserModel.findById(req.userId);
  if (!user) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
  res.json({ user: meToJson(user) });
});
