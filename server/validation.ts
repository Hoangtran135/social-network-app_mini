import { z, ZodType } from 'zod';
import { PAGE_CATEGORIES, PAGE_CTA_LABELS } from './models/Page';
import { REPORT_TARGETS, REPORT_REASONS } from './models/Report';
import { TOPIC_IDS } from './topics';
import { SIGNAL_TYPES } from './models/Signal';
import { RELATIONSHIP_STATUSES } from './models/User';
import { Request, Response, NextFunction } from 'express';

// Kiểm tra dữ liệu client gửi lên (req.body) trước khi vào route, dùng thư viện Zod.
// Mỗi "schema" bên dưới là bộ luật cho một API; dùng bằng cách: router.post('/x', validate(tênSchema), handler)

/** Middleware: dữ liệu sai luật → trả lỗi 400; đúng → thay req.body bằng dữ liệu đã làm sạch (trim, giá trị mặc định). */
export function validate(schema: ZodType) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      return res.status(400).json({
        error: 'Dữ liệu không hợp lệ.',
        details: result.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message })),
      });
    }
    req.body = result.data;
    next();
  };
}

// Một vài kiểu dùng lại nhiều lần
const id = z.string().regex(/^[0-9a-fA-F]{24}$/, 'ID không hợp lệ.');
const text = (max: number) => z.string().trim().max(max);
/**
 * Đường dẫn ảnh / video / tệp: đường dẫn trong site (vd. /uploads/abc.png) hoặc http(s)://.
 * Chặn các kiểu nguy hiểm như javascript:, data:, vbscript: (trình duyệt bỏ qua khoảng trắng / ký tự điều khiển ở đầu nên cũng bỏ trước khi xét).
 */
const url = z
  .string()
  .max(2000)
  .refine((value) => {
    const visible = [...value].filter((ch) => ch.charCodeAt(0) > 32).join(''); // bỏ khoảng trắng / ký tự điều khiển
    const scheme = visible.match(/^([a-z][a-z0-9+.-]*):/i); // phần 'xxx:' ở đầu (nếu có)
    return !scheme || /^https?$/i.test(scheme[1]);
  }, 'Đường dẫn tệp không hợp lệ.');
const email = z.string().trim().email().max(200);
const newPassword = z.string().min(6).max(200);
const postPrivacy = z.enum(['public', 'friends', 'only_me']);

// ----- Tài khoản -----
const topicId = z.enum(TOPIC_IDS);
const topicList = z.array(topicId).max(3);
/** Thăm dò ý kiến gắn vào bài: 2–6 lựa chọn, chọn một hoặc nhiều, có thể giới hạn thời gian (giờ). */
export const pollInput = z.object({ options: z.array(text(100).min(1)).min(2).max(6), multiple: z.boolean().default(false), durationHours: z.number().int().min(1).max(24 * 30).optional() });
export const voteSchema = z.object({ options: z.array(z.number().int().min(0).max(5)).max(6) });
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
  socialLinks: z.object(Object.fromEntries(SOCIAL_PLATFORMS.map((p) => [p, socialUrl.optional()])) as Record<(typeof SOCIAL_PLATFORMS)[number], z.ZodOptional<typeof socialUrl>>).optional(),
});

// ----- Bài viết -----
export const createPostSchema = z.object({
  content: text(10000).default(''),
  images: z.array(url).max(20).optional(),
  video: url.optional(),
  privacy: postPrivacy.default('public'),
  feeling: text(100).optional(),
  location: text(200).optional(),
  wallOwnerId: id.optional(),
  taggedUserIds: z.array(id).max(50).optional(),
  topics: z.array(topicId).max(3).optional(),
  poll: pollInput.optional(),
});
export const updatePostSchema = z.object({
  topics: z.array(topicId).max(3).optional(),
  content: text(10000).optional(),
  privacy: postPrivacy.optional(),
  feeling: text(100).optional(),
  images: z.array(url).max(20).optional(),
  video: url.optional(),
  location: text(200).optional(),
});
export const reactPostSchema = z.object({ type: z.enum(['like', 'love', 'haha', 'wow', 'sad', 'angry']) });
export const sharePostSchema = z.object({ message: text(2000).optional() });

// ----- Bình luận, story, bạn bè -----
/** Chủ bài ghim / bỏ ghim một bình luận */
export const pinCommentSchema = z.object({ commentId: id });

export const createCommentSchema = z.object({
  postId: id,
  content: text(3000).default(''),
  image: url.optional(),
  parentId: id.optional(),
  taggedUserIds: z.array(id).max(50).optional(),
});
export const updateCommentSchema = z.object({ content: text(3000) });
export const STORY_EMOJIS = ['❤️', '🔥', '👏', '😮', '😂'] as const;
export const reactStorySchema = z.object({ emoji: z.enum(STORY_EMOJIS) });
export const createStorySchema = z.object({
  type: z.enum(['image', 'text']),
  mediaUrl: url.optional(),
  textContent: text(500).optional(),
  backgroundGradient: z.string().max(200).optional(),
  privacy: z.enum(['public', 'friends']).default('public'),
});
export const sendFriendRequestSchema = z.object({ targetUserId: id });

// ----- Tin nhắn -----
export const createConversationSchema = z.object({
  participantId: id.optional(),
  participantIds: z.array(id).max(100).optional(),
  name: text(150).optional(),
});
export const CHAT_THEME_COLORS = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#475569'] as const;
export const setThemeSchema = z.object({ color: z.enum(CHAT_THEME_COLORS) });
export const setNicknameSchema = z.object({ userId: id, nickname: text(60).optional().default('') });
export const sendMessageSchema = z.object({
  content: text(5000).default(''),
  attachments: z
    .array(z.object({ type: z.enum(['image', 'file']), url, name: z.string().max(300), size: z.string().max(50).optional() }))
    .max(10)
    .optional(),
});
export const sharePostToChatSchema = z.object({ postId: id, message: text(2000).optional() });
export const reactMessageSchema = z.object({ emoji: z.string().min(1).max(8).optional() });

// ----- Reels (video ngắn) -----
export const createReelSchema = z.object({
  video: url.min(1),
  caption: text(300).default(''),
  privacy: z.enum(['public', 'friends']).default('public'),
});

// ----- Trang (fanpage) -----
const pageCategory = z.enum(PAGE_CATEGORIES);
const webUrl = z.string().trim().max(300).refine((v) => v === '' || /^https?:\/\//i.test(v), 'Website phải bắt đầu bằng http:// hoặc https://');
const phone = z.string().trim().max(30).refine((v) => v === '' || /^[0-9+().\-\s]{6,30}$/.test(v), 'Số điện thoại không hợp lệ.');
const pageContact = {
  phone: phone.optional(),
  email: z.string().trim().max(200).refine((v) => v === '' || z.string().email().safeParse(v).success, 'Email không hợp lệ.').optional(),
  hours: text(200).optional(),
  cta: z.object({ label: z.enum(PAGE_CTA_LABELS), url: webUrl.min(1) }).nullable().optional(),
  topics: topicList.optional(),
};
export const createPageSchema = z.object({
  ...pageContact,
  name: text(80).min(2),
  category: pageCategory.default('other'),
  description: text(1000).default(''),
  website: webUrl.optional(),
  address: text(200).optional(),
  avatar: url.optional(),
  cover: url.optional(),
});
export const updatePageSchema = z.object({
  ...pageContact,
  name: text(80).min(2).optional(),
  category: pageCategory.optional(),
  description: text(1000).optional(),
  website: webUrl.optional(),
  address: text(200).optional(),
  avatar: url.optional(),
  cover: url.optional(),
});
export const pageAdminSchema = z.object({ userId: id });
export const createPagePostSchema = z.object({
  poll: pollInput.optional(),
  content: text(10000).default(''),
  images: z.array(url).max(20).optional(),
  video: url.optional(),
});

// ----- Nhóm giao lưu -----
const groupPrivacy = z.enum(['public', 'private']);
const groupRules = z.array(text(300).min(1)).max(10);
const groupQuestions = z.array(text(150).min(1)).max(3);
export const createGroupSchema = z.object({
  topics: topicList.optional(),
  name: text(80).min(2),
  description: text(1000).default(''),
  privacy: groupPrivacy.default('public'),
  rules: groupRules.default([]),
  joinQuestions: groupQuestions.default([]),
  postApproval: z.boolean().default(false),
  avatar: url.optional(),
  cover: url.optional(),
});
// Sửa nhóm: chỉ gửi trường nào cần đổi (không có giá trị mặc định để không ghi đè trường không gửi)
export const updateGroupSchema = z.object({
  topics: topicList.optional(),
  name: text(80).min(2).optional(),
  description: text(1000).optional(),
  privacy: groupPrivacy.optional(),
  rules: groupRules.optional(),
  joinQuestions: groupQuestions.optional(),
  postApproval: z.boolean().optional(),
  avatar: url.optional(),
  cover: url.optional(),
});
export const joinGroupSchema = z.object({ answers: z.array(text(300)).max(3).default([]) });
export const setMemberRoleSchema = z.object({ role: z.enum(['admin', 'member']) });
export const transferGroupSchema = z.object({ userId: id });
export const createGroupPostSchema = z.object({
  poll: pollInput.optional(),
  announcement: z.boolean().optional(),
  content: text(10000).default(''),
  images: z.array(url).max(20).optional(),
  video: url.optional(),
  feeling: text(100).optional(),
  location: text(200).optional(),
});
export const reportGroupPostSchema = z.object({ reason: text(300).default('') });
export const resolveReportSchema = z.object({ action: z.enum(['dismiss', 'remove']) });

// ----- Quản trị hệ thống & báo cáo vi phạm
export const createReportSchema = z.object({ targetType: z.enum(REPORT_TARGETS), targetId: id, reason: z.enum(REPORT_REASONS), description: text(1000).default('') });
export const banUserSchema = z.object({ banned: z.boolean(), reason: text(500).default('') });
export const setUserRoleSchema = z.object({ role: z.enum(['user', 'admin']) });
export const handleReportSchema = z.object({ status: z.enum(['resolved', 'dismissed']), note: text(500).default(''), removeContent: z.boolean().default(false) });
export const announcementSchema = z.object({ title: text(100).min(1), message: text(1000).min(1), type: z.enum(['info', 'warning', 'alert']).default('info') });

// ----- Tín hiệu hành vi (gợi ý nội dung)
export const signalsSchema = z.object({
  events: z.array(z.object({ postId: id, type: z.enum(SIGNAL_TYPES), ms: z.number().int().min(0).max(600_000).optional() })).min(1).max(50),
});
export const reviewSchema = z.object({ rating: z.number().int().min(1).max(5), text: text(1000).default('') });

// ----- Sự kiện của nhóm
export const createEventSchema = z.object({ title: text(100).min(2), description: text(2000).default(''), location: text(200).default(''), startsAt: z.string().datetime({ offset: true }), endsAt: z.string().datetime({ offset: true }).optional() });
export const rsvpSchema = z.object({ status: z.enum(['going', 'interested', 'none']) });
