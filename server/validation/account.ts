import { z } from 'zod';
import { RELATIONSHIP_STATUSES } from '../models/User';
import { topicId, text, email, newPassword, url, id } from './fields';

// Luật cho tài khoản: đăng ký, đăng nhập, mật khẩu, hồ sơ cá nhân.

export const PURPOSES = ['make-friends', 'follow-news', 'share-moments', 'learn', 'business', 'entertainment'] as const;
/** Câu hỏi đăng ký (đều không bắt buộc): chủ đề quan tâm, mục đích dùng, nơi sống. */
const onboarding = {
  interests: z.array(topicId).max(8).optional(),
  purposes: z.array(z.enum(PURPOSES)).max(6).optional(),
  location: text(100).optional(),
};
export const registerSchema = z.object({
  name: text(100).min(1),
  username: text(30).min(3).regex(/^[a-zA-Z0-9_.]+$/, 'Username chỉ được chứa chữ, số, dấu chấm và gạch dưới.'),
  email,
  password: newPassword,
  ...onboarding,
});
export const loginSchema = z.object({ email, password: z.string().min(1).max(200) });
export const verifyEmailSchema = z.object({ email, token: z.string().min(1).max(500) });
export const forgotPasswordSchema = z.object({ email });
export const resetPasswordSchema = z.object({ email, token: z.string().min(1).max(500), password: newPassword });
export const changePasswordSchema = z.object({ currentPassword: z.string().min(1).max(200), newPassword });
export const AVATAR_FRAMES = ['none', 'blue', 'green', 'rose', 'gold', 'rainbow'] as const;
export const SOCIAL_PLATFORMS = ['facebook', 'github', 'linkedin', 'twitter', 'instagram', 'youtube', 'tiktok'] as const;
// Liên kết mạng xã hội: để trống (xoá) hoặc BẮT BUỘC bắt đầu bằng http(s):// — chặn "javascript:" và các giao thức nguy hiểm khác vì liên kết được đưa vào thẻ <a href>
const socialUrl = z
  .string()
  .trim()
  .max(300)
  .refine((v) => v === '' || /^https?:\/\/[^\s<>"']+$/i.test(v), 'Liên kết phải bắt đầu bằng http:// hoặc https://');

/** Mỗi mạng xã hội trong SOCIAL_PLATFORMS là một liên kết, được phép bỏ trống. */
type SocialLinksShape = Record<(typeof SOCIAL_PLATFORMS)[number], z.ZodOptional<typeof socialUrl>>;
const socialLinksShape = Object.fromEntries(SOCIAL_PLATFORMS.map((p) => [p, socialUrl.optional()])) as SocialLinksShape;

/**
 * Ngày sinh hợp lệ: dạng "YYYY-MM-DD", là ngày có thật (không có 30/02), không ở tương lai, từ năm 1900 trở đi.
 * Chuỗi rỗng cũng hợp lệ (= xoá ngày sinh khỏi hồ sơ).
 */
export function isValidBirthDate(value: string) {
  if (value === '') return true;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  const isRealDay = !isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
  const notInFuture = date.getTime() <= Date.now();
  return isRealDay && notInFuture && date.getUTCFullYear() >= 1900;
}

export const updateProfileSchema = z.object({
  name: text(100).min(1).optional(),
  bio: text(500).optional(),
  avatar: url.optional(),
  coverImage: url.optional(),
  workplace: text(150).optional(),
  education: text(150).optional(),
  location: text(150).optional(),
  website: text(300).optional(),
  avatarFrame: z.enum(AVATAR_FRAMES).optional(),
  interests: onboarding.interests,
  purposes: onboarding.purposes,
  birthDate: z.string().refine(isValidBirthDate, 'Ngày sinh không hợp lệ.').optional(),
  relationship: z.enum(RELATIONSHIP_STATUSES).or(z.literal('')).optional(), // '' = không hiển thị
  socialLinks: z.object(socialLinksShape).optional(),
});

export const sendFriendRequestSchema = z.object({ targetUserId: id });
