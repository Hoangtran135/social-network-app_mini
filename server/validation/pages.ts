import { z } from 'zod';
import { PAGE_CATEGORIES, PAGE_CTA_LABELS } from '../models/Page';
import { text, topicList, url, id } from './fields';
import { pollInput } from './posts';

// Luật cho Trang (fanpage): thông tin trang, quản trị viên, bài viết, đánh giá.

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
  feeling: text(100).optional(),
  location: text(200).optional(),
  topics: topicList.optional(),
});

export const reviewSchema = z.object({ rating: z.number().int().min(1).max(5), text: text(1000).default('') });
