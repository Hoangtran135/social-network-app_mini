import { getId, Doc } from '../format/common';

// VAI TRÒ TRONG TRANG (từ cao xuống thấp), giống Facebook:
//   owner     — chủ trang: làm mọi việc, phân quyền, xoá trang
//   admin     — quản trị viên: mọi việc trừ phân quyền và xoá trang
//   editor    — biên tập viên: đăng / hẹn giờ / xoá bài, tạo sự kiện, trả lời tin nhắn, xem thống kê
//   moderator — kiểm duyệt viên: trả lời tin nhắn, xoá / ghim bình luận trên bài của trang, xem thống kê
// Trang truyền vào phải có owner, admins, editors, moderators (đã populate hoặc chỉ là id đều được).

export type PageRole = 'owner' | 'admin' | 'editor' | 'moderator';

function hasUser(users: Doc[] | undefined, userId: string) {
  return (users || []).some((user: Doc) => getId(user) === userId);
}

/** Vai trò của một người trong trang; null = người xem thường. */
export function pageRoleOf(page: Doc, userId: string): PageRole | null {
  if (getId(page.owner) === userId) return 'owner';
  if (hasUser(page.admins, userId)) return 'admin';
  if (hasUser(page.editors, userId)) return 'editor';
  if (hasUser(page.moderators, userId)) return 'moderator';
  return null;
}

/** Người này là chủ trang hoặc quản trị viên. */
export function isAdminOf(page: Doc, userId: string) {
  const role = pageRoleOf(page, userId);
  return role === 'owner' || role === 'admin';
}

/** Người này đăng / hẹn giờ / xoá bài, tạo sự kiện được (chủ trang, quản trị viên, biên tập viên). */
export function isEditorOf(page: Doc, userId: string) {
  return isAdminOf(page, userId) || pageRoleOf(page, userId) === 'editor';
}

/** Id của cả đội quản lý trang: chủ trang + quản trị viên + biên tập viên + kiểm duyệt viên. */
export function pageTeamIds(page: Doc): string[] {
  const all = [page.owner, ...(page.admins || []), ...(page.editors || []), ...(page.moderators || [])].map(getId);
  return [...new Set(all)];
}
