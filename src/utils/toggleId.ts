// Bật / tắt một lựa chọn trong danh sách id (chọn bạn bè để gắn thẻ, chọn chủ đề, chọn mục đích sử dụng...).

/** Chưa có id thì thêm vào cuối, có rồi thì bỏ ra. Trả về MẢNG MỚI (không sửa mảng cũ — React cần mảng mới để vẽ lại). */
export function toggleId(ids: string[], id: string) {
  if (ids.includes(id)) return ids.filter((x) => x !== id);
  return [...ids, id];
}
