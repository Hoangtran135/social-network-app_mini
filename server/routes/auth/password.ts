import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { UserModel } from '../../models/User';
import { siteOrigin } from '../../utils/origins';
import { disconnectUser } from '../../socketServer';
import { sendPasswordResetEmail } from '../../services/email';
import { validate, forgotPasswordSchema, resetPasswordSchema } from '../../validation';
import { createSecret, isSecretValid } from './secretLink';

// Quên mật khẩu: (1) nhập email → nhận link có mã bí mật, (2) mở link và đặt mật khẩu mới.

export const passwordRouter = Router();

const LINK_HOURS = 1;

/** Bước 1: gửi link đặt lại mật khẩu. Email không có tài khoản vẫn trả ok, để người lạ không dò được email nào đã đăng ký. */
passwordRouter.post('/forgot-password', validate(forgotPasswordSchema), async (req, res) => {
  const user = await UserModel.findOne({ email: req.body.email.toLowerCase() });
  if (user) {
    const { secret, secretHash, expires } = createSecret(LINK_HOURS);
    user.resetTokenHash = secretHash;
    user.resetTokenExpires = expires;
    await user.save();
    const resetUrl = `${siteOrigin(req)}/reset-password?token=${secret}&email=${encodeURIComponent(user.email)}`;
    // Gửi mail lỗi thì chỉ ghi log: vẫn trả ok như mọi trường hợp khác, để không lộ email nào có tài khoản.
    try {
      await sendPasswordResetEmail(user.email, resetUrl);
    } catch (error) {
      console.error('Gửi email thất bại:', error);
    }
  }
  res.json({ ok: true });
});

/** Bước 2: đặt mật khẩu mới. Mọi thiết bị đang đăng nhập (có thể là của kẻ đã lấy được mật khẩu cũ) đều bị đăng xuất. */
passwordRouter.post('/reset-password', validate(resetPasswordSchema), async (req, res) => {
  const { email, token, password } = req.body;
  const user = await UserModel.findOne({ email: email.toLowerCase() });
  if (!user || !isSecretValid(token, user.resetTokenHash, user.resetTokenExpires)) {
    return res.status(400).json({ error: 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.' });
  }

  user.passwordHash = await bcrypt.hash(password, 10);
  user.resetTokenHash = undefined; // link chỉ dùng được một lần
  user.resetTokenExpires = undefined;
  user.tokenVersion = (user.tokenVersion ?? 0) + 1; // token cũ mang số version cũ → hết dùng được
  await user.save();
  disconnectUser(user.id);
  res.json({ ok: true });
});
