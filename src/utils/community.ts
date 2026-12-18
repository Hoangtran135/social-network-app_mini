// Nhãn tiếng Việt cho các giá trị của nhóm / trang / thăm dò.

export const CTA_LABELS = { contact: 'Liên hệ', shop: 'Mua ngay', book: 'Đặt lịch', learn: 'Tìm hiểu thêm', call: 'Gọi ngay', sign_up: 'Đăng ký' } as const;

/** Thời gian còn lại của thăm dò: "Còn 3 giờ", "Còn 2 ngày", "Đã kết thúc"; không có hạn → rỗng. */
export function pollTimeLeft(endsAt: string | undefined, now = Date.now()) {
  if (!endsAt) return '';
  const ms = new Date(endsAt).getTime() - now;
  if (ms <= 0) return 'Đã kết thúc';
  const hours = Math.ceil(ms / 3_600_000);
  return hours < 24 ? `Còn ${hours} giờ` : `Còn ${Math.ceil(hours / 24)} ngày`;
}

export function pollEnded(endsAt: string | undefined, now = Date.now()) {
  return !!endsAt && new Date(endsAt).getTime() <= now;
}
