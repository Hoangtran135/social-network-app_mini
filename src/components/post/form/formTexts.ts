import { User } from '../../../types';

/** Các cảm xúc chọn được khi đăng bài. */
export const FEELINGS = [
  'hạnh phúc 😊',
  'hào hứng 🌟',
  'thư giãn ☕',
  'tuyệt vời 🌄',
  'đang ăn 🍕',
  'đang du lịch ✈️',
  'đang code 💻',
  'yêu đời ❤️',
];

interface FormTextOptions {
  isEdit: boolean;
  pageId?: string;
  pageName?: string;
  groupId?: string;
  groupName?: string;
  wallOwner?: User;
}

/** Tiêu đề hộp thoại và chữ trên nút đăng, tuỳ theo đang sửa bài hay đăng lên trang / nhóm / tường bạn bè / tường mình. */
export function formTexts(options: FormTextOptions) {
  if (options.isEdit) return { title: 'Chỉnh sửa bài viết', submit: 'Lưu thay đổi' };
  if (options.pageId) return { title: `Đăng lên trang ${options.pageName || ''}`.trim(), submit: 'Đăng lên trang' };
  if (options.groupId) return { title: `Đăng vào nhóm ${options.groupName || ''}`.trim(), submit: 'Đăng vào nhóm' };
  if (options.wallOwner) return { title: `Đăng lên tường của ${options.wallOwner.name}`, submit: 'Đăng lên tường' };
  return { title: 'Tạo bài viết mới', submit: 'Đăng bài viết' };
}

/**
 * Dòng chữ "ai xem được bài" của bài Trang / bài nhóm (do hệ thống quy định nên không cho chọn).
 * Trả về chuỗi rỗng = bài thường, người dùng được chọn quyền riêng tư.
 */
export function fixedAudience(options: { isPagePost: boolean; isGroupPost: boolean; isEdit: boolean }) {
  if (options.isPagePost) return '🌐 Công khai · đăng với tư cách trang';
  if (options.isGroupPost) return options.isEdit ? '👥 Bài trong nhóm' : '👥 Thành viên nhóm';
  return '';
}
