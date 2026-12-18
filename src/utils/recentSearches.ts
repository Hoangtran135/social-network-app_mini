import { readStored, removeStored, writeStored } from './localStore';

// Lịch sử tìm kiếm gần đây của từng tài khoản. Chỉ lưu trên trình duyệt, không gửi lên server.
// Quy tắc: từ khoá mới nhất đứng đầu, không lặp lại (không phân biệt hoa / thường), giữ tối đa MAX_RECENT_SEARCHES mục.

export const MAX_RECENT_SEARCHES = 8;

/** Mỗi tài khoản một danh sách riêng, để dùng chung máy không thấy lịch sử của nhau. */
function storageKey(userId: string) {
  return `recentSearches:${userId}`;
}

function isSameText(a: string, b: string) {
  return a.toLowerCase() === b.toLowerCase();
}

export function loadRecentSearches(userId: string): string[] {
  const saved = readStored<unknown>(storageKey(userId), []);
  if (!Array.isArray(saved)) return []; // dữ liệu lạ (bị sửa tay...) → coi như chưa có
  return saved.filter((item): item is string => typeof item === 'string');
}

/** Thêm một từ khoá lên đầu danh sách; trả về danh sách mới. */
export function addRecentSearch(userId: string, query: string): string[] {
  const others = loadRecentSearches(userId).filter((item) => !isSameText(item, query));
  const next = [query, ...others].slice(0, MAX_RECENT_SEARCHES);
  writeStored(storageKey(userId), next);
  return next;
}

/** Bỏ một từ khoá khỏi danh sách; trả về danh sách mới. */
export function removeRecentSearch(userId: string, query: string): string[] {
  const next = loadRecentSearches(userId).filter((item) => item !== query);
  writeStored(storageKey(userId), next);
  return next;
}

export function clearRecentSearches(userId: string) {
  removeStored(storageKey(userId));
}
