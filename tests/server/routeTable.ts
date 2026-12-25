import type { Express } from 'express';

// BẢNG MỌI ROUTE CỦA API — dùng chung cho các test ma trận (xác thực, id sai, id không tồn tại...).
// Đường dẫn viết theo kiểu Express: ":id", ":userId"... là THAM SỐ, test sẽ thay bằng giá trị cụ thể.
// Thêm route mới ở server thì thêm vào bảng này: test "bảng route khớp với server" (matrix-auth.test.ts) sẽ báo nếu quên.

export type Method = 'get' | 'post' | 'patch' | 'delete';
export type Route = [Method, string];

/** Không cần đăng nhập (đăng ký, đăng nhập, quên / đặt lại mật khẩu, xác minh email). */
export const PUBLIC_ROUTES: Route[] = [
  ['post', '/api/auth/register'],
  ['post', '/api/auth/login'],
  ['post', '/api/auth/forgot-password'],
  ['post', '/api/auth/reset-password'],
];

/** Chỉ quản trị viên hệ thống (role = admin). */
export const ADMIN_ROUTES: Route[] = [
  ['get', '/api/admin/stats'],
  ['get', '/api/admin/audit-logs'],
  ['get', '/api/admin/users'],
  ['patch', '/api/admin/users/:id/ban'],
  ['patch', '/api/admin/users/:id/role'],
  ['get', '/api/admin/posts'],
  ['get', '/api/admin/comments'],
  ['get', '/api/admin/groups'],
  ['get', '/api/admin/pages'],
  ['delete', '/api/admin/posts/:id'],
  ['delete', '/api/admin/comments/:id'],
  ['delete', '/api/admin/groups/:id'],
  ['delete', '/api/admin/pages/:id'],
  ['get', '/api/admin/reports'],
  ['patch', '/api/admin/reports/:id'],
  ['get', '/api/admin/announcements'],
  ['post', '/api/admin/announcements'],
  ['delete', '/api/admin/announcements/:id'],
];

/** Cần đăng nhập (người dùng thường). */
export const USER_ROUTES: Route[] = [
  // Tài khoản
  ['post', '/api/auth/logout'],
  ['get', '/api/auth/me'],
  // Người dùng
  ['get', '/api/users'],
  ['get', '/api/users/me/blocked'],
  ['get', '/api/users/me/following'],
  ['patch', '/api/users/me'],
  ['patch', '/api/users/me/password'],
  ['get', '/api/users/:id'],
  ['get', '/api/users/:id/posts'],
  ['post', '/api/users/:id/block'],
  ['delete', '/api/users/:id/block'],
  ['get', '/api/users/:id/follow-stats'],
  ['post', '/api/users/:id/follow'],
  ['delete', '/api/users/:id/follow'],
  // Bài viết
  ['get', '/api/posts'],
  ['get', '/api/posts/saved'],
  ['get', '/api/posts/recommended'],
  ['post', '/api/posts'],
  ['get', '/api/posts/:id'],
  ['patch', '/api/posts/:id'],
  ['delete', '/api/posts/:id'],
  ['post', '/api/posts/:id/vote'],
  ['post', '/api/posts/:id/react'],
  ['post', '/api/posts/:id/pin'],
  ['post', '/api/posts/:id/toggle-comments'],
  ['post', '/api/posts/:id/pin-comment'],
  ['post', '/api/posts/:id/hide'],
  ['delete', '/api/posts/:id/hide'],
  ['post', '/api/posts/:id/save'],
  ['post', '/api/posts/:id/share'],
  // Bình luận
  ['get', '/api/comments'],
  ['post', '/api/comments'],
  ['patch', '/api/comments/:id'],
  ['delete', '/api/comments/:id'],
  ['post', '/api/comments/:id/react'],
  // Bạn bè
  ['get', '/api/friends'],
  ['get', '/api/friends/suggestions'],
  ['get', '/api/friends/requests'],
  ['get', '/api/friends/requests/sent'],
  ['post', '/api/friends/requests'],
  ['get', '/api/friends/of/:userId'],
  ['post', '/api/friends/requests/:id/accept'],
  ['post', '/api/friends/requests/:id/reject'],
  ['delete', '/api/friends/requests/:id'],
  ['delete', '/api/friends/:userId'],
  // Tin nhắn
  ['get', '/api/messages/conversations'],
  ['post', '/api/messages/conversations'],
  ['patch', '/api/messages/conversations/:id/nickname'],
  ['patch', '/api/messages/conversations/:id/theme'],
  ['get', '/api/messages/conversations/:id/messages'],
  ['post', '/api/messages/conversations/:id/read'],
  ['post', '/api/messages/conversations/:id/messages'],
  ['post', '/api/messages/conversations/:id/share-post'],
  ['delete', '/api/messages/conversations/:id/messages/:messageId'],
  ['post', '/api/messages/conversations/:id/messages/:messageId/delete-for-me'],
  ['post', '/api/messages/conversations/:id/messages/:messageId/react'],
  ['get', '/api/messages/conversations/:id/messages/search'],
  ['get', '/api/messages/conversations/:id/media'],
  ['patch', '/api/messages/conversations/:id/messages/:messageId'],
  ['post', '/api/messages/conversations/:id/messages/:messageId/pin'],
  ['post', '/api/messages/conversations/:id/mute'],
  ['patch', '/api/messages/conversations/:id'],
  ['post', '/api/messages/conversations/:id/members'],
  ['delete', '/api/messages/conversations/:id/members/:userId'],
  ['post', '/api/messages/conversations/:id/leave'],
  // Thông báo
  ['get', '/api/notifications'],
  ['patch', '/api/notifications/read-all'],
  ['patch', '/api/notifications/:id/read'],
  // Story, reels
  ['get', '/api/stories'],
  ['post', '/api/stories'],
  ['delete', '/api/stories/:id'],
  ['post', '/api/stories/:id/view'],
  ['post', '/api/stories/:id/react'],
  ['get', '/api/reels'],
  ['post', '/api/reels'],
  ['get', '/api/reels/:id'],
  ['post', '/api/reels/:id/view'],
  // Trang (fanpage)
  ['get', '/api/pages/suggested'],
  ['get', '/api/pages'],
  ['post', '/api/pages'],
  ['get', '/api/pages/:id'],
  ['patch', '/api/pages/:id'],
  ['delete', '/api/pages/:id'],
  ['post', '/api/pages/:id/follow'],
  ['delete', '/api/pages/:id/follow'],
  ['get', '/api/pages/:id/insights'],
  ['get', '/api/pages/:id/followers'],
  ['post', '/api/pages/:id/admins'],
  ['delete', '/api/pages/:id/admins/:userId'],
  ['get', '/api/pages/:id/posts'],
  ['post', '/api/pages/:id/posts'],
  ['post', '/api/pages/:id/posts/:postId/pin'],
  ['delete', '/api/pages/:id/posts/:postId'],
  ['get', '/api/pages/:id/reviews'],
  ['post', '/api/pages/:id/reviews'],
  ['delete', '/api/pages/:id/reviews'],
  ['get', '/api/pages/:id/scheduled'],
  ['post', '/api/pages/:id/scheduled'],
  ['delete', '/api/pages/:id/scheduled/:scheduledId'],
  ['post', '/api/pages/:id/scheduled/:scheduledId/publish'],
  ['get', '/api/pages/:id/events'],
  ['post', '/api/pages/:id/events'],
  ['post', '/api/pages/:id/events/:eventId/rsvp'],
  ['delete', '/api/pages/:id/events/:eventId'],
  ['post', '/api/pages/:id/message'],
  ['post', '/api/pages/:id/invites'],
  // Nhóm
  ['get', '/api/groups/suggested'],
  ['get', '/api/groups'],
  ['post', '/api/groups'],
  ['get', '/api/groups/:id'],
  ['patch', '/api/groups/:id'],
  ['delete', '/api/groups/:id'],
  ['post', '/api/groups/:id/join'],
  ['delete', '/api/groups/:id/join'],
  ['get', '/api/groups/:id/members'],
  ['post', '/api/groups/:id/members/:userId/approve'],
  ['post', '/api/groups/:id/members/:userId/reject'],
  ['delete', '/api/groups/:id/members/:userId'],
  ['patch', '/api/groups/:id/members/:userId'],
  ['post', '/api/groups/:id/transfer'],
  ['get', '/api/groups/:id/posts'],
  ['post', '/api/groups/:id/posts'],
  ['post', '/api/groups/:id/posts/:postId/pin'],
  ['post', '/api/groups/:id/posts/:postId/approve'],
  ['post', '/api/groups/:id/posts/:postId/reject'],
  ['delete', '/api/groups/:id/posts/:postId'],
  ['post', '/api/groups/:id/posts/:postId/report'],
  ['get', '/api/groups/:id/reports'],
  ['post', '/api/groups/:id/reports/:reportId/resolve'],
  ['get', '/api/groups/:id/events'],
  ['post', '/api/groups/:id/events'],
  ['post', '/api/groups/:id/events/:eventId/rsvp'],
  ['delete', '/api/groups/:id/events/:eventId'],
  ['get', '/api/groups/invites'],
  ['post', '/api/groups/:id/invites'],
  ['post', '/api/groups/:id/invites/accept'],
  ['delete', '/api/groups/:id/invites'],
  ['post', '/api/groups/:id/bans/:userId'],
  ['get', '/api/groups/:id/bans'],
  ['delete', '/api/groups/:id/bans/:userId'],
  ['get', '/api/groups/:id/photos'],
  ['get', '/api/groups/:id/hashtags'],
  ['get', '/api/groups/:id/stats'],
  ['post', '/api/groups/:id/chat'],
  // Khác
  ['get', '/api/search'],
  ['get', '/api/trending'],
  ['post', '/api/signals'],
  ['post', '/api/reports'],
  ['post', '/api/upload'],
];

/** Mọi route cần đăng nhập = người dùng thường + quản trị. */
export const PROTECTED_ROUTES: Route[] = [...USER_ROUTES, ...ADMIN_ROUTES];

/** Tên các tham số trong một đường dẫn, theo thứ tự: '/api/groups/:id/members/:userId' → ['id', 'userId']. */
export function paramsOf(path: string): string[] {
  return (path.match(/:\w+/g) ?? []).map((p) => p.slice(1));
}

/** Thay tham số bằng giá trị: fillPath('/api/posts/:id', { id: 'abc' }) → '/api/posts/abc'. Tham số không có giá trị dùng `fallback`. */
export function fillPath(path: string, values: Record<string, string>, fallback = ''): string {
  return path.replace(/:(\w+)/g, (_match, name: string) => values[name] ?? fallback);
}

// ----- Đọc danh sách route THẬT từ app Express (để đối chiếu với bảng ở trên) -----

interface Layer {
  name?: string;
  regexp?: RegExp;
  route?: { path: string; methods: Record<string, boolean> };
  handle?: { stack?: Layer[] };
}

/** Đường dẫn gắn router con, đọc từ biểu thức chính quy Express 4 tạo ra: /^\/api\/auth\/?(?=\/|$)/i → "/api/auth". */
function mountPathOf(layer: Layer): string {
  const source = layer.regexp?.source ?? '';
  return source.replace('^', '').replace('\\/?(?=\\/|$)', '').replace(/\\\//g, '/');
}

/** Mọi route của app dạng "GET /api/posts/:id" (đi hết các router con lồng nhau). */
export function listAppRoutes(app: Express): string[] {
  const found: string[] = [];
  const walk = (stack: Layer[], prefix: string) => {
    for (const layer of stack) {
      if (layer.route) {
        const path = layer.route.path === '/' ? prefix : prefix + layer.route.path;
        for (const method of Object.keys(layer.route.methods)) found.push(`${method.toUpperCase()} ${path}`);
      } else if (layer.name === 'router' && layer.handle?.stack) {
        walk(layer.handle.stack, prefix + mountPathOf(layer));
      }
    }
  };
  walk((app as unknown as { _router: { stack: Layer[] } })._router.stack, '');
  return found;
}
