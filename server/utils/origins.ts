import type { Request } from 'express';

// Địa chỉ của trang web (phần "https://ten-mien.vn"), cấu hình bằng biến CORS_ORIGIN trong file .env.

/** Các địa chỉ giao diện được phép, cách nhau bằng dấu phẩy. Danh sách rỗng = chưa cấu hình (chạy thử ở máy). */
export function allowedOrigins(): string[] {
  const list = (process.env.CORS_ORIGIN || '').split(',');
  return list.map((origin) => origin.trim()).filter(Boolean);
}

/**
 * Địa chỉ trang web dùng để ghép liên kết trong email (đặt lại mật khẩu, xác minh email).
 * KHÔNG tin header Origin / Host do client gửi: kẻ xấu có thể xin đặt lại mật khẩu cho người khác kèm "Origin: https://trang-gia.com",
 * nạn nhân bấm link trong email thì mã bí mật bay sang trang giả. Vì vậy chỉ dùng địa chỉ nằm trong danh sách đã cấu hình.
 */
export function siteOrigin(req: Request): string {
  const allowed = allowedOrigins();
  const requested = req.headers.origin;
  if (allowed.length === 0) return requested || `${req.protocol}://${req.get('host')}`; // chạy thử ở máy: dùng địa chỉ đang mở
  if (requested && allowed.includes(requested)) return requested;
  return allowed[0];
}
