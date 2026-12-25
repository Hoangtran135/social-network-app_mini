import { z } from 'zod';
import { RELATIONSHIP_STATUSES, GENDERS } from '../models/User';
import { topicId, text, email, newPassword, url, id } from './fields';

// Luật cho tài khoản: đăng ký, đăng nhập, mật khẩu, hồ sơ cá nhân.

export const PURPOSES = ['make-friends', 'follow-news', 'share-moments', 'learn', 'business', 'entertainment'] as const;
/** Tuổi tối thiểu để đăng ký (giống các mạng xã hội lớn). */
export const MIN_AGE = 13;

/** Ngày sinh "YYYY-MM-DD" đã đủ MIN_AGE tuổi tính đến hôm nay chưa. */
export function isOldEnough(birthDate: string, now = new Date()) {
  const latestAllowed = new Date(now);
  latestAllowed.setUTCFullYear(now.getUTCFullYear() - MIN_AGE);
  // Hai chuỗi cùng dạng "YYYY-MM-DD" nên so sánh chữ cũng là so sánh ngày
  return birthDate <= latestAllowed.toISOString().slice(0, 10);
}

/** Câu hỏi làm quen (đều không bắt buộc): chủ đề quan tâm, mục đích dùng. Trả lời ở trang /welcome ngay sau khi đăng ký. */
const onboarding = {
  // Set bỏ các lựa chọn bị gửi trùng
  interests: z.array(topicId).max(8).transform((list) => [...new Set(list)]).optional(),
  purposes: z.array(z.enum(PURPOSES)).max(6).transform((list) => [...new Set(list)]).optional(),
};
export const registerSchema = z.object({
  name: text(100).min(1),
  username: text(30).min(3).regex(/^[a-zA-Z0-9_.]+$/, 'Username chỉ được chứa chữ, số, dấu chấm và gạch dưới.'),
  email,
  password: newPassword,
  // Ngày sinh bắt buộc, là ngày có thật và đủ tuổi tối thiểu
  birthDate: z
    .string()
    .min(1, 'Vui lòng nhập ngày sinh.')
    .refine(isValidBirthDate, 'Ngày sinh không hợp lệ.')
    .refine((value) => isOldEnough(value), `Bạn cần đủ ${MIN_AGE} tuổi để đăng ký.`),
  gender: z.enum(GENDERS, { error: 'Vui lòng chọn giới tính.' }),
});
export const loginSchema = z.object({ email, password: z.string().min(1).max(200) });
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
  gender: z.enum(GENDERS).optional(),
  relationship: z.enum(RELATIONSHIP_STATUSES).or(z.literal('')).optional(), // '' = không hiển thị
  socialLinks: z.object(socialLinksShape).optional(),
});

export const sendFriendRequestSchema = z.object({ targetUserId: id });
