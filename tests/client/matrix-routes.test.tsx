// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, screen, waitFor, within } from './harness';
import { db, calls } from './fakeServer';

// MA TRẬN GIAO DIỆN THEO TRANG: mọi trang × giao diện sáng / tối × bề rộng màn hình (điện thoại / laptop / màn rộng).
// Mỗi ô kiểm tra những điều PHẢI đúng ở mọi trang:
//   - hiện đúng trang (tiêu đề h1 đúng nội dung) và CHỈ MỘT h1 (trình đọc màn hình dựa vào h1 để biết đang ở đâu);
//   - tiêu đề tab trình duyệt đúng; chế độ tối bật / tắt đúng lựa chọn;
//   - bố cục 3 cột đúng luật: mục nội dung rộng (hồ sơ, bạn bè, nhóm, trang) không có cột phải;
//     cột phải chỉ có từ 1280px (riêng bảng tin luôn dựng sẵn, CSS tự ẩn / hiện);
//   - không rơi vào màn hình "Rất tiếc, đã có lỗi xảy ra".
// Thêm: phân quyền vào trang (chưa đăng nhập / không phải quản trị) và màn hình lỗi có nút "Thử lại" ở các trang tải dữ liệu.

beforeEach(() => installBrowserStubs());

const asAdmin = () => void (db.me = { ...db.me, role: 'admin' });
const WIDE_SECTIONS = ['profile', 'friends', 'groups', 'pages'];
const FULL_SECTIONS = ['search']; // bỏ cả menu trái lẫn cột phải
const WIDTHS = [390, 1280, 1920];
const THEMES = ['light', 'dark'] as const;
const CRASH_TEXT = 'Rất tiếc, đã có lỗi xảy ra';

interface RouteCase {
  path: string;
  /** Nội dung h1 của trang. */
  heading: string | RegExp;
  /** Tiêu đề tab trình duyệt. */
  tab: string;
}

const MAIN_ROUTES: RouteCase[] = [
  { path: '/', heading: /, Hoàng 👋$/, tab: 'Bảng tin · SocialNet' },
  { path: '/profile/u1', heading: 'Trần Xuân Hoàng', tab: 'Trang cá nhân · SocialNet' },
  { path: '/profile/f1', heading: 'Bạn Một', tab: 'Trang cá nhân · SocialNet' },
  { path: '/settings/profile', heading: 'Chỉnh sửa hồ sơ', tab: 'Chỉnh sửa hồ sơ · SocialNet' },
  { path: '/settings', heading: 'Cài đặt tài khoản', tab: 'Cài đặt · SocialNet' },
  { path: '/settings/blocked', heading: 'Danh sách chặn', tab: 'Danh sách chặn · SocialNet' },
  { path: '/friends', heading: 'Bạn bè', tab: 'Bạn bè · SocialNet' },
  { path: '/notifications', heading: 'Thông báo', tab: 'Thông báo · SocialNet' },
  { path: '/saved', heading: 'Bài viết đã lưu', tab: 'Đã lưu · SocialNet' },
  { path: '/hashtag/dulich', heading: '#dulich', tab: 'Hashtag · SocialNet' },
  { path: '/groups', heading: 'Nhóm', tab: 'Nhóm · SocialNet' },
  { path: '/groups/g1', heading: 'Nhóm Công Khai', tab: 'Nhóm · SocialNet' },
  { path: '/pages', heading: 'Trang', tab: 'Trang · SocialNet' },
  { path: '/pages/pg1', heading: 'Trang Công Nghệ', tab: 'Trang · SocialNet' },
  { path: '/reels', heading: 'Reels', tab: 'Reels · SocialNet' },
  { path: '/search?q=Bạn', heading: 'Kết quả cho "Bạn"', tab: 'Tìm kiếm · SocialNet' },
  { path: '/post/p1', heading: 'Bài viết của Bạn Một', tab: 'Bài viết · SocialNet' },
];

const ADMIN_ROUTES: RouteCase[] = [
  { path: '/admin', heading: 'Tổng quan hệ thống', tab: 'Quản trị · Tổng quan · SocialNet' },
  { path: '/admin/users', heading: 'Người dùng', tab: 'Quản trị · Người dùng · SocialNet' },
  { path: '/admin/posts', heading: 'Bài viết & Reels', tab: 'Quản trị · Bài viết · SocialNet' },
  { path: '/admin/comments', heading: 'Bình luận', tab: 'Quản trị · Bình luận · SocialNet' },
  { path: '/admin/groups', heading: 'Nhóm & Trang', tab: 'Quản trị · Nhóm & Trang · SocialNet' },
  { path: '/admin/reports', heading: 'Báo cáo vi phạm', tab: 'Quản trị · Báo cáo · SocialNet' },
  { path: '/admin/announcements', heading: 'Thông báo hệ thống', tab: 'Quản trị · Thông báo hệ thống · SocialNet' },
  { path: '/admin/audit', heading: 'Nhật ký quản trị', tab: 'Quản trị · Nhật ký · SocialNet' },
];

/** Trang dành cho người chưa đăng nhập: h1 luôn là tên ứng dụng, tên trang nằm ở h2. */
const AUTH_ROUTES: { path: string; subheading: string | null; tab: string }[] = [
  { path: '/login', subheading: 'Đăng nhập tài khoản', tab: 'Đăng nhập · SocialNet' },
  { path: '/register', subheading: 'Đăng ký tài khoản', tab: 'Đăng ký · SocialNet' },
  { path: '/forgot-password', subheading: 'Quên mật khẩu?', tab: 'Quên mật khẩu · SocialNet' },
  { path: '/reset-password', subheading: null, tab: 'Đặt lại mật khẩu · SocialNet' },
];

/** Kiểm tra chung cho mọi trang: đúng 1 h1, chế độ sáng / tối, tiêu đề tab, không bị sập. */
function expectCommon(theme: 'light' | 'dark', tab: string) {
  expect(document.querySelectorAll('h1')).toHaveLength(1);
  expect(document.documentElement.classList.contains('dark')).toBe(theme === 'dark');
  expect(document.title).toBe(tab);
  expect(screen.queryByText(CRASH_TEXT)).toBeNull();
}

describe(`Trang sau khi đăng nhập × giao diện × bề rộng (${MAIN_ROUTES.length} trang × ${THEMES.length} × ${WIDTHS.length})`, () => {
  for (const route of MAIN_ROUTES) {
    const pathname = route.path.split('?')[0];
    const isWide = WIDE_SECTIONS.includes(pathname.split('/')[1]);
    const isFull = FULL_SECTIONS.includes(pathname.split('/')[1]);
    let layoutName = 'khung 3 cột';
    if (isWide) layoutName = 'nội dung rộng';
    if (isFull) layoutName = 'trọn bề ngang, không menu trái';
    for (const theme of THEMES) {
      for (const width of WIDTHS) {
        const hasRightColumn = !isWide && !isFull && (pathname === '/' || width >= 1280);
        it(`${route.path} | ${theme === 'dark' ? 'tối' : 'sáng'} | ${width}px → ${layoutName}, ${hasRightColumn ? 'có' : 'không có'} cột phải`, async () => {
          window.innerWidth = width;
          localStorage.setItem('theme', theme);
          renderApp(route.path);
          await screen.findByRole('heading', { level: 1, name: route.heading });
          expectCommon(theme, route.tab);
          const grid = document.querySelector('.layout-grid')!;
          expect(grid.classList.contains('layout-grid--wide')).toBe(isWide);
          expect(grid.classList.contains('layout-grid--full')).toBe(isFull);
          expect(screen.queryByRole('complementary', { name: 'Menu chính' }) === null).toBe(isFull);
          expect(document.querySelector('.layout-right') !== null).toBe(hasRightColumn);
        });
      }
    }
  }
});

describe(`Trang quản trị × giao diện (${ADMIN_ROUTES.length} trang × ${THEMES.length})`, () => {
  for (const route of ADMIN_ROUTES) {
    for (const theme of THEMES) {
      it(`${route.path} | ${theme === 'dark' ? 'tối' : 'sáng'}`, async () => {
        localStorage.setItem('theme', theme);
        renderApp(route.path, { seed: asAdmin });
        await screen.findByRole('heading', { level: 1, name: route.heading });
        expectCommon(theme, route.tab);
        expect(screen.getByRole('link', { name: /Về mạng xã hội/ })).toBeTruthy();
      });
    }
  }
});

describe(`Trang chưa đăng nhập × giao diện (${AUTH_ROUTES.length} trang × ${THEMES.length})`, () => {
  for (const route of AUTH_ROUTES) {
    for (const theme of THEMES) {
      it(`${route.path} | ${theme === 'dark' ? 'tối' : 'sáng'}`, async () => {
        localStorage.setItem('theme', theme);
        renderApp(route.path, { loggedIn: false });
        await screen.findByRole('heading', { level: 1, name: 'SocialNet' });
        if (route.subheading) expect(screen.getByRole('heading', { level: 2, name: route.subheading })).toBeTruthy();
        expectCommon(theme, route.tab);
      });
    }
  }
});

describe('Phân quyền vào trang', () => {
  for (const route of [...MAIN_ROUTES, ...ADMIN_ROUTES]) {
    it(`chưa đăng nhập mở ${route.path} → chuyển tới trang đăng nhập`, async () => {
      const { location } = renderApp(route.path, { loggedIn: false });
      await waitFor(() => expect(location()).toBe('/login'));
      expect(await screen.findByRole('heading', { level: 2, name: 'Đăng nhập tài khoản' })).toBeTruthy();
    });
  }
  for (const route of ADMIN_ROUTES) {
    it(`người dùng thường mở ${route.path} → về bảng tin`, async () => {
      const { location } = renderApp(route.path);
      await waitFor(() => expect(location()).toBe('/'));
      expect(screen.queryByRole('heading', { level: 1, name: route.heading })).toBeNull();
    });
  }
  for (const path of ['/login', '/register', '/forgot-password']) {
    it(`đã đăng nhập mà mở ${path} → về bảng tin`, async () => {
      const { location } = renderApp(path);
      await waitFor(() => expect(location()).toBe('/'));
      expect(await screen.findByRole('heading', { level: 1, name: /, Hoàng 👋$/ })).toBeTruthy();
    });
  }
  for (const path of ['/reset-password']) {
    it(`đã đăng nhập vẫn mở được ${path} (bấm liên kết trong email khi đang đăng nhập)`, async () => {
      const { location } = renderApp(path);
      await screen.findByRole('heading', { level: 1, name: 'SocialNet' });
      expect(location()).toBe(path);
    });
  }
});

describe('Màn hình lỗi khi tải dữ liệu thất bại → bấm "Thử lại" thì tải lại được', () => {
  // [trang, request bị lỗi lần đầu, câu báo lỗi, có phải trang quản trị không]
  const cases: [string, string, string, boolean][] = [
    ['/', 'GET /posts/recommended', 'Không tải được bảng tin', false],
    ['/groups', 'GET /groups', 'Không tải được danh sách nhóm', false],
    ['/groups/g1', 'GET /groups/g1', 'Không tải được nhóm', false],
    ['/groups/g1', 'GET /groups/g1/posts', 'Không tải được bài viết của nhóm', false],
    ['/pages', 'GET /pages', 'Không tải được danh sách trang', false],
    ['/pages/pg1', 'GET /pages/pg1', 'Không tải được trang', false],
    ['/pages/pg1', 'GET /pages/pg1/posts', 'Không tải được bài viết của trang', false],
    ['/reels', 'GET /reels', 'Không tải được Reels', false],
    ['/search?q=Bạn', 'GET /search', 'Không tải được kết quả', false],
    ['/admin', 'GET /admin/stats', 'Không tải được dữ liệu', true],
    ['/admin/users', 'GET /admin/users', 'Không tải được dữ liệu', true],
    ['/admin/reports', 'GET /admin/reports', 'Không tải được dữ liệu', true],
    ['/admin/announcements', 'GET /admin/announcements', 'Không tải được dữ liệu', true],
  ];
  for (const [path, request, message, admin] of cases) {
    it(`${path} | ${request} lỗi → "${message}" → "Thử lại" → tải lại thành công`, async () => {
      const failingPath = request.slice('GET '.length);
      const { user } = renderApp(path, {
        seed: () => {
          if (admin) asAdmin();
          db.failNext.add(request);
        },
      });
      const alert = (await screen.findByText(message)).closest('[role="alert"]') as HTMLElement;
      await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
      await waitFor(() => expect(screen.queryByText(message)).toBeNull());
      const requests = calls.filter((c) => c.method === 'GET' && c.path.split('?')[0] === failingPath);
      expect(requests.length).toBeGreaterThanOrEqual(2); // lần lỗi + lần thử lại
      expect(screen.queryByText(CRASH_TEXT)).toBeNull();
    });
  }
});
