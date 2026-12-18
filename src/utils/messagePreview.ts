import { Message } from '../types';

/** Tóm tắt một tin nhắn thành một dòng chữ: dùng ở danh sách chat và ở thông báo "có tin nhắn mới". */
export function messagePreview(message: Message): string {
  if (message.isRecalled) return 'Tin nhắn đã được thu hồi';
  if (message.content) return message.content;
  if (message.sharedPostId) return 'Đã chia sẻ một bài viết';
  return 'Đã gửi một tệp đính kèm';
}
