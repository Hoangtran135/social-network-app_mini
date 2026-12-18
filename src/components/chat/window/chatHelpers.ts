import { Message } from '../../../types';
import { timeAgo } from '../../../utils/format';

// Hằng số và hàm nhỏ dùng chung cho cửa sổ chat.

export const REACTION_EMOJIS = ['👍', '❤️', '😂', '😮', '😢', '👏'];
export const QUICK_EMOJIS = ['👍', '❤️', '😂', '🔥', '🎉', '🚀', '😍', '👏'];
/** Các màu chủ đề chọn được; màu đầu tiên là màu mặc định. */
export const THEME_COLORS = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#475569'];

/** Màn hình hẹp (điện thoại): cửa sổ chat chiếm cả màn hình. */
export function isPhone() {
  return !window.matchMedia('(min-width: 640px)').matches;
}

/** Dòng trạng thái dưới tên người chat: đang online / hoạt động bao lâu trước / không rõ. */
export function activityText(partner: { isOnline?: boolean; lastActive?: string }) {
  if (partner.isOnline) return 'Đang hoạt động';
  if (partner.lastActive) return `Hoạt động ${timeAgo(partner.lastActive)}`;
  return 'Không hoạt động';
}

/** Trạng thái của tin mình gửi: đã xem > đã nhận > đã gửi. */
export function deliveryStatus(message: Message) {
  if (message.isRead) return 'Đã xem';
  if (message.deliveredTo?.length) return 'Đã nhận';
  return 'Đã gửi';
}

/** Màu bong bóng tin nhắn: đã thu hồi = xám nghiêng; của mình = chữ trắng (nền theo màu chủ đề); của người kia = nền trắng. */
export function bubbleClass(isRecalled: boolean | undefined, isMine: boolean) {
  if (isRecalled) return 'bg-slate-100 text-slate-400 italic';
  if (isMine) return 'text-white';
  return 'bg-white text-slate-800 border border-slate-200';
}
