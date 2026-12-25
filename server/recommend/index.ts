// GỢI Ý NỘI DUNG dựa trên điểm chung và HÀNH VI của người dùng. Không dùng AI bên ngoài, chỉ là cộng trừ điểm, chạy ngay trong server.
//
// Đọc các file theo thứ tự này:
//   1. profile.ts     — HỒ SƠ SỞ THÍCH: mỗi chủ đề được bao nhiêu điểm với người này (từ lựa chọn ở trang chào mừng / hồ sơ và từ hành vi)
//   2. closeness.ts   — ĐỘ THÂN THIẾT: người này hay tương tác với ai
//   3. posts.ts       — chấm điểm từng bài viết cho bảng tin "Dành cho bạn" và giải thích vì sao gợi ý
//   4. arrange.ts     — sắp lại danh sách bài: không để cùng một người / chủ đề liền nhau, xen bài khám phá
//   5. friends.ts     — gợi ý kết bạn
//   6. communities.ts — gợi ý nhóm và trang
//   signals.ts        — ghi lại hành vi (xem, lưu, ẩn bài...) để làm nguyên liệu cho hồ sơ sở thích

export * from './profile';
export * from './posts';
export * from './friends';
export * from './communities';
export * from './reels';
