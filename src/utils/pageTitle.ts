// Tiêu đề tab trình duyệt theo trang đang mở, ví dụ "Bạn bè · SocialNet".
// Trang không có trong bảng thì chỉ hiện "SocialNet". Dùng ở component PageTitle (App.tsx).

export const APP_NAME = 'SocialNet';

/** Đường dẫn cố định → tên trang. */
const EXACT_TITLES: Record<string, string> = {
  '/': 'Bảng tin',
  '/login': 'Đăng nhập',
  '/register': 'Đăng ký',
  '/forgot-password': 'Quên mật khẩu',
  '/reset-password': 'Đặt lại mật khẩu',
  '/verify-email': 'Xác minh email',
  '/settings/profile': 'Chỉnh sửa hồ sơ',
  '/settings': 'Cài đặt',
  '/settings/blocked': 'Danh sách chặn',
  '/friends': 'Bạn bè',
  '/notifications': 'Thông báo',
  '/saved': 'Đã lưu',
  '/memories': 'Kỷ niệm',
  '/groups': 'Nhóm',
  '/pages': 'Trang',
  '/reels': 'Reels',
  '/search': 'Tìm kiếm',
  '/admin': 'Quản trị · Tổng quan',
  '/admin/users': 'Quản trị · Người dùng',
  '/admin/posts': 'Quản trị · Bài viết',
  '/admin/comments': 'Quản trị · Bình luận',
  '/admin/groups': 'Quản trị · Nhóm & Trang',
  '/admin/reports': 'Quản trị · Báo cáo',
  '/admin/announcements': 'Quản trị · Thông báo hệ thống',
  '/admin/audit': 'Quản trị · Nhật ký',
};

/** Đường dẫn có tham số (id, tag...) → tên trang, xét theo phần đầu của đường dẫn. */
const PREFIX_TITLES: [prefix: string, title: string][] = [
  ['/profile/', 'Trang cá nhân'],
  ['/hashtag/', 'Hashtag'],
  ['/groups/', 'Nhóm'],
  ['/pages/', 'Trang'],
  ['/post/', 'Bài viết'],
];

export function titleForPath(pathname: string): string {
  // "/friends/" và "/friends" là cùng một trang → bỏ dấu "/" thừa ở cuối (trừ trang chủ "/").
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;

  const exact = EXACT_TITLES[path];
  if (exact) return `${exact} · ${APP_NAME}`;

  const byPrefix = PREFIX_TITLES.find(([prefix]) => path.startsWith(prefix));
  if (byPrefix) return `${byPrefix[1]} · ${APP_NAME}`;

  return APP_NAME;
}
