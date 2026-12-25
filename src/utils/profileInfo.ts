import { Gender, RelationshipStatus } from '../types';

// Tiện ích cho thông tin hồ sơ: chữ hiển thị của tình trạng mối quan hệ, giới tính và định dạng sinh nhật.

/** Giá trị lưu ở server → chữ hiển thị (thứ tự này cũng là thứ tự trong ô chọn). */
export const RELATIONSHIP_LABELS: Record<RelationshipStatus, string> = {
  single: 'Độc thân',
  dating: 'Đang hẹn hò',
  engaged: 'Đã đính hôn',
  married: 'Đã kết hôn',
  complicated: 'Mối quan hệ phức tạp',
};

/** Giới tính lưu ở server → chữ hiển thị (thứ tự này cũng là thứ tự các nút chọn). */
export const GENDER_LABELS: Record<Gender, string> = {
  male: 'Nam',
  female: 'Nữ',
  other: 'Khác',
};

/** Ngày muộn nhất được chọn làm ngày sinh khi đăng ký: phải đủ 13 tuổi (cùng luật với server). */
export function latestBirthDateForSignUp(now = new Date()) {
  const latest = new Date(now);
  latest.setFullYear(now.getFullYear() - 13);
  return latest.toISOString().slice(0, 10);
}

/** Sinh nhật "MM-DD" → "15 tháng 3". */
export function formatBirthday(monthDay: string) {
  const [month, day] = monthDay.split('-');
  return `${Number(day)} tháng ${Number(month)}`;
}

/** Ngày hôm nay (theo giờ máy người xem) dạng "MM-DD" để so với sinh nhật của bạn bè. */
export function todayMonthDay(now = new Date()) {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${month}-${day}`;
}
