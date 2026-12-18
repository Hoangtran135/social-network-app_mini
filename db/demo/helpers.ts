// Các hàm nhỏ dùng chung cho script tạo dữ liệu demo: thời gian, đường dẫn ảnh, số ngẫu nhiên.
import mongoose from 'mongoose';

/** Một người dùng demo đã lưu vào database (chỉ gồm các trường mà script cần dùng). */
export type SeedUser = { _id: mongoose.Types.ObjectId; username: string; email: string };

// ===== THỜI GIAN =====
export const MINUTE = 60 * 1000;
export const HOUR = 60 * MINUTE;
export const DAY = 24 * HOUR;

/** Mốc thời gian cách hiện tại một khoảng (tính bằng mili giây). */
export function ago(ms: number) {
  return new Date(Date.now() - ms);
}

/** Đúng ngày + tháng hôm nay nhưng lùi về `yearsBack` năm trước, vào giờ/phút cho trước — dùng cho bài "Kỷ niệm". */
export function sameDayYearsAgo(yearsBack: number, hour: number, minute: number) {
  const now = new Date();
  return new Date(now.getFullYear() - yearsBack, now.getMonth(), now.getDate(), hour, minute);
}

// ===== ẢNH MINH HOẠ =====
/** Ảnh đại diện hoạt hình (DiceBear): cùng chuỗi `seed` thì luôn ra cùng một ảnh. */
export function avatarUrl(seed: string) {
  return `https://api.dicebear.com/7.x/avataaars/svg?seed=${seed}`;
}

/** Ảnh phong cảnh ngẫu nhiên (Picsum) theo `seed` và kích thước. */
export function photoUrl(seed: string, width = 800, height = 600) {
  return `https://picsum.photos/seed/${seed}/${width}/${height}`;
}

// ===== SỐ NGẪU NHIÊN =====
// Bộ sinh số ngẫu nhiên có "hạt giống" cố định → chạy lại script vẫn ra đúng một bộ dữ liệu.
// Lưu ý: chỉ cần đổi THỨ TỰ gọi các hàm dưới đây là dữ liệu tạo ra sẽ khác đi.
let seed = 20260923;

/** Số thực ngẫu nhiên trong khoảng [0, 1). */
export function rand() {
  seed = (seed * 1664525 + 1013904223) % 4294967296;
  return seed / 4294967296;
}

/** Số nguyên ngẫu nhiên trong khoảng [min, max]. */
export function randInt(min: number, max: number) {
  return min + Math.floor(rand() * (max - min + 1));
}

/** Một phần tử ngẫu nhiên của danh sách. */
export function pick<T>(list: readonly T[]) {
  return list[Math.floor(rand() * list.length)];
}

/** Bản sao của danh sách với thứ tự bị xáo trộn (danh sách gốc giữ nguyên). */
export function shuffle<T>(list: readonly T[]) {
  return [...list].sort(() => rand() - 0.5);
}
