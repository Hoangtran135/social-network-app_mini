import { z } from 'zod';
import { text, topicList, url, id } from './fields';
import { pollInput } from './posts';

// Luật cho nhóm: thông tin nhóm, thành viên, bài viết, báo cáo, sự kiện.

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
  topics: topicList.optional(),
});
export const inviteToGroupSchema = z.object({ userIds: z.array(id).min(1).max(50) });
export const reportGroupPostSchema = z.object({ reason: text(300).default('') });
export const resolveReportSchema = z.object({ action: z.enum(['dismiss', 'remove']) });

export const createEventSchema = z.object({
  title: text(100).min(2),
  description: text(2000).default(''),
  location: text(200).default(''),
  startsAt: z.string().datetime({ offset: true }),
  endsAt: z.string().datetime({ offset: true }).optional(),
});
export const rsvpSchema = z.object({ status: z.enum(['going', 'interested', 'none']) });
