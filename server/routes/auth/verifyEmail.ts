import { Router } from 'express';
import { UserModel } from '../../models/User';
import { requireAuth } from '../../jwtAuth';
import { siteOrigin } from '../../utils/origins';
import { sendVerificationEmail } from '../../services/email';
import { validate, verifyEmailSchema } from '../../validation';
import { Doc } from '../../format';
import { createSecret, isSecretValid } from './secretLink';

// Xác minh email sau khi đăng ký. Chưa xác minh vẫn dùng được trang, chỉ có một dải nhắc ở đầu màn hình.
// Tài khoản tạo từ trước khi có tính năng này không có trường emailVerified → coi như đã xác minh, nên luôn so sánh với `false`.

export const verifyEmailRouter = Router();

const LINK_HOURS = 24;

/** Tạo mã xác minh mới và gửi link vào email. Lỗi gửi mail chỉ ghi log, không làm hỏng việc đăng ký. */
export async function sendVerificationLink(user: Doc, origin: string) {
  const { secret, secretHash, expires } = createSecret(LINK_HOURS);
  user.verifyTokenHash = secretHash;
  user.verifyTokenExpires = expires;
  await user.save();
  const verifyUrl = `${origin}/verify-email?token=${secret}&email=${encodeURIComponent(user.email)}`;
  try {
    await sendVerificationEmail(user.email, verifyUrl);
  } catch (error) {
    console.error('Gửi email xác minh thất bại:', error);
  }
}

/** Người dùng bấm link trong email. Đã xác minh rồi thì vẫn trả ok (bấm link lần 2 không báo lỗi). */
verifyEmailRouter.post('/verify-email', validate(verifyEmailSchema), async (req, res) => {
  const { email, token } = req.body;
  const user = await UserModel.findOne({ email: email.toLowerCase() });
  if (user && user.emailVerified !== false) return res.json({ ok: true });
  if (!user || !isSecretValid(token, user.verifyTokenHash, user.verifyTokenExpires)) {
    return res.status(400).json({ error: 'Liên kết xác minh không hợp lệ hoặc đã hết hạn.' });
  }

  user.emailVerified = true;
  user.verifyTokenHash = undefined;
  user.verifyTokenExpires = undefined;
  await user.save();
  res.json({ ok: true });
});

/** Gửi lại email xác minh (người đang đăng nhập). */
verifyEmailRouter.post('/resend-verification', requireAuth, async (req, res) => {
  const user = await UserModel.findById(req.userId);
  if (!user) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
  if (user.emailVerified !== false) return res.status(400).json({ error: 'Email này đã được xác minh.' });
  await sendVerificationLink(user, siteOrigin(req));
  res.json({ ok: true });
});
