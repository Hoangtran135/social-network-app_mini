// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, screen, within } from './harness';
import { db } from './fakeServer';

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

