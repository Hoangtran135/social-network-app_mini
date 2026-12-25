// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, screen, waitFor, within } from './harness';
import { db, calls, makeUser } from './fakeServer';
import type { Post } from '../../src/types';

// Bảng tin chen dải Reels (sau bài thứ 4) và "Những người bạn có thể biết" (sau bài thứ 12).

beforeEach(() => installBrowserStubs());

/** n bài thường của bạn bè, bài 0 mới nhất. */
const manyPosts = (n: number): Post[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `fs${i}`,
    author: makeUser('f1', 'Bạn Một'),
    content: `Bài số ${i}`,
    privacy: 'public',
    createdAt: new Date(Date.now() - i * 60_000).toISOString(),
    reactions: [],
    commentsCount: 0,
    sharesCount: 0,
  }));

const keepReels = () => {
  const reels = db.posts.filter((p) => p.kind === 'reel');
  db.posts = [...manyPosts(15), ...reels];
};

describe('Dải chen giữa bảng tin', () => {
  it('dải Reels nằm ngay sau bài thứ 4; bấm một reel mở đúng reel đó ở mục Reels', async () => {
    const { user, location } = renderApp('/', { seed: keepReels });
    const strip = await screen.findByRole('region', { name: 'Reels' });
    expect(strip.previousElementSibling?.querySelector('article')?.id ?? strip.previousElementSibling?.id).toBe('post-fs3');
    const reel = within(strip).getByRole('link', { name: 'Reel của Bạn Một' });
    await user.click(reel);
    await waitFor(() => expect(location()).toBe('/reels?reel=rl1'));
  });

  it('dải "Những người bạn có thể biết" sau bài thứ 12: X bỏ qua một người, "Thêm bạn bè" gửi lời mời, "Xem tất cả" mở tab Gợi ý', async () => {
    const seed = () => {
      keepReels();
      db.users.push(makeUser('sg1', 'Người Gợi Ý'), makeUser('sg2', 'Người Gợi Ý Hai'));
    };
    const { user, location } = renderApp('/', { seed });
    const people = () => screen.getByRole('region', { name: 'Những người bạn có thể biết' });
    await screen.findByRole('region', { name: 'Những người bạn có thể biết' });
    await user.click(within(people()).getByRole('button', { name: 'Bỏ qua Người Lạ' }));
    expect(within(people()).queryByRole('button', { name: 'Bỏ qua Người Lạ' })).toBeNull();

    const card = within(people()).getAllByRole('button', { name: /Thêm bạn bè/ })[0];
    await user.click(card);
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/friends/requests')).toBe(true));

    await user.click(within(people()).getByRole('link', { name: 'Xem tất cả' }));
    await waitFor(() => expect(location()).toBe('/friends?tab=suggestions'));
    expect(screen.getByRole('button', { name: /Gợi ý/ }).getAttribute('aria-pressed')).toBe('true');
  });

  it('ít bài (chưa tới bài thứ 4) thì không chen dải nào', async () => {
    renderApp('/', { seed: () => void (db.posts = manyPosts(3)) });
    await screen.findByText('Bài số 2');
    expect(screen.queryByRole('region', { name: 'Reels' })).toBeNull();
    expect(screen.queryByRole('region', { name: 'Những người bạn có thể biết' })).toBeNull();
  });

  it('không có reel nào thì dải Reels tự ẩn, dải gợi ý kết bạn vẫn hiện', async () => {
    renderApp('/', { seed: () => void (db.posts = manyPosts(15)) });
    await screen.findByText('Bài số 0');
    await screen.findByRole('region', { name: 'Những người bạn có thể biết' });
    expect(screen.queryByRole('region', { name: 'Reels' })).toBeNull();
  });

  it('hết gợi ý kết bạn → dải tự ẩn; bấm mũi tên thì hàng thẻ cuộn sang phải', async () => {
    const { user } = renderApp('/', { seed: keepReels });
    const strip = await screen.findByRole('region', { name: 'Reels' });
    const row = strip.querySelector('.overflow-x-auto') as HTMLElement;
    row.scrollBy = vi.fn();
    await user.click(within(strip).getByRole('button', { name: 'Xem thêm bên phải' }));
    expect(row.scrollBy).toHaveBeenCalledWith({ left: 320, behavior: 'smooth' });

    const people = await screen.findByRole('region', { name: 'Những người bạn có thể biết' });
    for (const button of within(people).getAllByRole('button', { name: /^Bỏ qua/ })) await user.click(button);
    expect(screen.queryByRole('region', { name: 'Những người bạn có thể biết' })).toBeNull();
  });
});
