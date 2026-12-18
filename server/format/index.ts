// ĐỔI DỮ LIỆU TRONG MONGODB THÀNH JSON trả về cho trình duyệt. Làm 3 việc:
//   - đổi _id thành id dạng chuỗi;
//   - bỏ các trường bí mật (mật khẩu, token, email của người khác...);
//   - đổi Map thành object thường.
// Dạng JSON ở đây phải khớp với các kiểu trong src/types/ phía giao diện.

export * from './common';
export * from './users';
export * from './posts';
export * from './chat';
export * from './community';
