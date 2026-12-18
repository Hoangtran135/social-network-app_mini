/** Các tab của trang cá nhân. */
export type ProfileTab = 'posts' | 'friends' | 'photos' | 'about';

const TABS: ProfileTab[] = ['posts', 'friends', 'photos', 'about'];

/** Đổi giá trị ?tab= trên địa chỉ thành tên tab; giá trị lạ hoặc không có thì mở tab bài viết. */
export function toProfileTab(value: string | null): ProfileTab {
  if (TABS.includes(value as ProfileTab)) return value as ProfileTab;
  return 'posts';
}
