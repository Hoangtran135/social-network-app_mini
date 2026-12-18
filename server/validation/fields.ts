import { z } from 'zod';
import { TOPIC_IDS } from '../utils/topics';

// Các "mảnh luật" dùng lại ở nhiều schema: id, đoạn chữ, đường dẫn tệp, email, chủ đề...

// Một vài kiểu dùng lại nhiều lần
export const id = z.string().regex(/^[0-9a-fA-F]{24}$/, 'ID không hợp lệ.');
/**
 * Chữ người dùng gõ: bỏ khoảng trắng hai đầu, chuẩn hoá Unicode về dạng NFC ("dựng sẵn"), tối đa max ký tự.
 * Vì sao NFC: cùng chữ "Việt" nhưng có bộ gõ tạo ra dạng "tổ hợp" (e + dấu rời). Lưu một dạng duy nhất thì
 * tìm kiếm, #hashtag và tự gán chủ đề mới khớp đúng (xem containsRegex trong server/utils/regex.ts).
 */
export function text(max: number) {
  return z.string().trim().normalize('NFC').max(max);
}

/**
 * Đường dẫn ảnh / video / tệp: đường dẫn trong site (vd. /uploads/abc.png) hoặc http(s)://.
 * Chặn các kiểu nguy hiểm như javascript:, data:, vbscript: (trình duyệt bỏ qua khoảng trắng / ký tự điều khiển ở đầu nên cũng bỏ trước khi xét).
 */
export const url = z
  .string()
  .max(2000)
  .refine((value) => {
    const visible = [...value].filter((ch) => ch.charCodeAt(0) > 32).join(''); // bỏ khoảng trắng / ký tự điều khiển
    const scheme = visible.match(/^([a-z][a-z0-9+.-]*):/i); // phần 'xxx:' ở đầu (nếu có)
    return !scheme || /^https?$/i.test(scheme[1]);
  }, 'Đường dẫn tệp không hợp lệ.');
export const email = z.string().trim().email().max(200);
export const newPassword = z.string().min(6).max(200);
export const postPrivacy = z.enum(['public', 'friends', 'only_me']);

export const topicId = z.enum(TOPIC_IDS);
export const topicList = z.array(topicId).max(3);
