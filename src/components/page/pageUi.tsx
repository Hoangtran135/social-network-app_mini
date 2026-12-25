import { Page, PageCategory, PageRole } from '../../types';

// Dữ liệu dùng chung cho các màn hình Trang (fanpage): tên hiển thị của danh mục và vai trò, quyền theo vai trò.
// (Ảnh đại diện của Trang dùng SquareAvatar trong components/ui/Avatars.tsx.)

export const PAGE_CATEGORIES: { key: PageCategory; label: string }[] = [
  { key: 'brand', label: 'Thương hiệu' },
  { key: 'business', label: 'Doanh nghiệp' },
  { key: 'community', label: 'Cộng đồng' },
  { key: 'public_figure', label: 'Người của công chúng' },
  { key: 'entertainment', label: 'Giải trí' },
  { key: 'education', label: 'Giáo dục' },
  { key: 'nonprofit', label: 'Tổ chức phi lợi nhuận' },
  { key: 'other', label: 'Khác' },
];

export function categoryLabel(key: PageCategory | string) {
  return PAGE_CATEGORIES.find((c) => c.key === key)?.label ?? 'Khác';
}

export const PAGE_ROLE_LABELS: Record<PageRole, string> = {
  owner: 'Chủ trang',
  admin: 'Quản trị viên',
  editor: 'Biên tập viên',
  moderator: 'Kiểm duyệt viên',
};

/** Chủ trang hoặc quản trị viên: sửa trang, xem người theo dõi. */
export function isPageAdmin(page: Page) {
  return page.myRole === 'owner' || page.myRole === 'admin';
}

/** Đăng / hẹn giờ / xoá bài, tạo sự kiện được: chủ trang, quản trị viên, biên tập viên. */
export function isPageEditor(page: Page) {
  return isPageAdmin(page) || page.myRole === 'editor';
}
