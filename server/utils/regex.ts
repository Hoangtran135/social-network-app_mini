// Tiện ích chuỗi / regex dùng chung cho các API tìm kiếm.

/** Thoát ký tự đặc biệt của regex để người dùng gõ gì thì tìm đúng chữ đó (và không thể chèn regex độc hại). */
export function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Regex "có chứa chữ này" (không phân biệt hoa thường) cho ô tìm kiếm, vd containsRegex('hà nội') khớp "Hà Nội đẹp".
 * Chuẩn hoá Unicode về dạng NFC trước: cùng là chữ "Việt" nhưng có bộ gõ tạo ra dạng "tổ hợp" (e + dấu rời),
 * còn nội dung đã lưu luôn ở dạng "dựng sẵn" (xem hàm text() trong server/validation/fields.ts) → không chuẩn hoá thì sẽ không khớp.
 */
export function containsRegex(text: string) {
  return new RegExp(escapeRegex(text.normalize('NFC')), 'i');
}
