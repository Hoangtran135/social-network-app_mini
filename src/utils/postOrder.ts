import { Post } from '../types';

// Thứ tự sắp xếp danh sách bài viết (dùng với .sort). Các nơi hiện bài đều sắp lại theo hàm này vì danh sách `posts` trong
// SocialContext gộp bài từ nhiều nguồn (bảng tin, trang cá nhân, nhóm...) nên không có thứ tự cố định.

/** Bài mới nhất đứng trước. */
export function byNewest(a: Post, b: Post) {
  return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
}

/** Giống thứ tự của server ở trang cá nhân, nhóm và Trang: bài thông báo → bài ghim → mới nhất. */
export function byPinnedThenNewest(a: Post, b: Post) {
  return Number(!!b.announcement) - Number(!!a.announcement) || Number(!!b.pinned) - Number(!!a.pinned) || byNewest(a, b);
}
