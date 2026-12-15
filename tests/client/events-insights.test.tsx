// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, screen, within } from './harness';
import { db } from './fakeServer';
import type { PageInsights } from '../../src/types';

// "Vì sao tôi thấy bài này?", sự kiện của nhóm (RSVP, tạo, xoá, realtime) và thống kê của trang.

beforeEach(() => installBrowserStubs());

describe('Vì sao tôi thấy bài này?', () => {
  it('bài gợi ý có nút; bấm hiện các lý do, bấm lại thì ẩn; bài của chính mình không có nút', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await user.click(screen.getByRole('button', { name: 'Dành cho bạn' }));
    const [first] = await screen.findAllByRole('button', { name: /Vì sao tôi thấy bài này/ });
    await user.click(first);
    const list = screen.getByRole('list', { name: 'Lý do gợi ý' });
    expect(within(list).getByText(/Bài của bạn bè/)).toBeTruthy();
    expect(first.getAttribute('aria-expanded')).toBe('true');
    await user.click(first);
    expect(screen.queryByRole('list', { name: 'Lý do gợi ý' })).toBeNull();
    const mine = db.posts.filter((p) => !p.groupId && !p.kind && p.author.id === db.me.id).length;
    expect(screen.getAllByRole('button', { name: /Vì sao tôi thấy bài này/ }).length).toBe(document.querySelectorAll('article').length - mine);
  });
});


const insights = (extra: Partial<PageInsights> = {}): PageInsights => ({
  followers: Array.from({ length: 14 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, count: i === 13 ? 4 : 0 })),
  newFollowers: 4,
  totals: { followers: 12, posts: 3, reactions: 9, comments: 5, shares: 2 },
  topPosts: [{ id: 't1', content: 'Bài hay nhất', reactions: 6, comments: 3, shares: 1, createdAt: new Date().toISOString() }, { id: 't2', content: '', reactions: 1, comments: 0, shares: 0, createdAt: new Date().toISOString() }],
  rating: { avg: 4.5, count: 2 },
  ...extra,
});
const openInsights = async (data: PageInsights, seed?: () => void) => {
  const ctx = renderApp('/pages/pg2', { seed: () => { db.insights = data; seed?.(); } });
  await ctx.user.click(await screen.findByRole('button', { name: /^Quản trị/ }));
  return ctx;
};

describe('Thống kê của trang', () => {
  it('hiện tổng số liệu, người theo dõi mới 14 ngày, bài nổi bật và điểm đánh giá', async () => {
    await openInsights(insights());
    expect(await screen.findByText('Thống kê trang')).toBeTruthy();
    expect(screen.getByTestId('insight-followers').textContent).toBe('12');
    expect(screen.getByTestId('insight-reactions').textContent).toBe('9');
    expect(screen.getByRole('img', { name: 'Người theo dõi mới 14 ngày qua: 4' })).toBeTruthy();
    expect(screen.getByText('Bài hay nhất')).toBeTruthy();
    expect(screen.getByText('(bài chỉ có ảnh / video)')).toBeTruthy();
    expect(screen.getByText(/Điểm đánh giá: 4.5 \/ 5 \(2 lượt\)/)).toBeTruthy();
  });

  it('trang chưa có bài / đánh giá → báo trống, không hiện điểm đánh giá', async () => {
    await openInsights(insights({ topPosts: [], rating: { avg: 0, count: 0 } }));
    expect(await screen.findByText('Trang chưa có bài viết nào.')).toBeTruthy();
    expect(screen.queryByText(/Điểm đánh giá/)).toBeNull();
  });

  it('tải lỗi → hiện lỗi, "Thử lại" gọi lại server', async () => {
    const { user } = await openInsights(insights(), () => void db.failNext.add('GET /pages/pg2/insights'));
    const alert = await screen.findByText('Không tải được thống kê');
    await user.click(within(alert.closest('[role="alert"]') as HTMLElement).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Thống kê trang')).toBeTruthy();
  });
});
