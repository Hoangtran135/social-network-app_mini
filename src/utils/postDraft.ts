import { readStored, removeStored, writeStored } from './localStore';

// Bản nháp bài viết: chữ đang gõ dở trong hộp "Tạo bài viết mới" được lưu trên trình duyệt,
// lỡ tay đóng hộp thoại hay tải lại trang thì mở lại vẫn còn. Đăng bài xong thì bản nháp bị xoá.
// Chỉ dùng cho bài mới đăng lên tường của chính mình (không dùng khi sửa bài, đăng vào nhóm / trang / tường người khác).

/** Mỗi tài khoản một bản nháp riêng. */
function draftKey(userId: string) {
  return `postDraft:${userId}`;
}

export function loadPostDraft(userId: string): string {
  const saved = readStored<unknown>(draftKey(userId), '');
  return typeof saved === 'string' ? saved : '';
}

/** Lưu chữ đang gõ; nếu ô nhập đã trống thì xoá bản nháp. */
export function savePostDraft(userId: string, text: string) {
  if (text.trim()) writeStored(draftKey(userId), text);
  else removeStored(draftKey(userId));
}

export function clearPostDraft(userId: string) {
  removeStored(draftKey(userId));
}
