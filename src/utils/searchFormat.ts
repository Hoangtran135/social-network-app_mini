import { Post } from '../types';

// Hàm nhỏ phục vụ hiển thị kết quả tìm kiếm.

/** Đường dẫn mở thẳng một bài viết: reel → mục Reels; mọi bài khác (kể cả bài trong nhóm, bài của Trang) → trang xem bài. */
export function postHref(post: Post) {
  return post.kind === 'reel' ? `/reels?reel=${post.id}` : `/post/${post.id}`;
}

/** Cắt đoạn nội dung quanh từ khoá để hiện làm tóm tắt (tối đa `max` ký tự, thêm "…" ở phần bị cắt). */
export function snippet(text: string, query: string, max = 120) {
  const flat = text.replace(/\s+/g, ' ').trim();
  if (flat.length <= max) return flat;
  const at = flat.toLowerCase().indexOf(query.toLowerCase().replace(/^#/, ''));
  const start = Math.max(0, Math.min(at < 0 ? 0 : at - 30, flat.length - max));
  return `${start > 0 ? '…' : ''}${flat.slice(start, start + max)}${start + max < flat.length ? '…' : ''}`;
}
