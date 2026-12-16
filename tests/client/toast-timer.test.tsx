// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, screen, act } from './harness';
import { makeUser, serverEmit } from './fakeServer';

// Toast tự tắt sau vài giây; khi có toast mới, hẹn giờ của toast cũ không được tắt nhầm toast mới.

beforeEach(() => installBrowserStubs());
afterEach(() => vi.useRealTimers());

/** Server báo có thông báo mới → hiện toast "Bạn Một <nội dung>" (toast bấm được: hiện 6 giây). */
const notify = (id: string, content: string) =>
  act(() => serverEmit('notification:new', { id, userId: 'u1', actor: makeUser('f1', 'Bạn Một'), type: 'system', content, isRead: false, createdAt: new Date().toISOString() }));
const wait = (ms: number) => act(async () => void vi.advanceTimersByTime(ms));

describe('Hẹn giờ tự tắt toast', () => {
  it('toast thông báo tự tắt sau 6 giây', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderApp('/');
    await feedLoaded();
    notify('t1', 'gửi lời chào');
    expect(await screen.findByText('Bạn Một gửi lời chào')).toBeTruthy();
    await wait(5000);
    expect(screen.getByText('Bạn Một gửi lời chào')).toBeTruthy(); // chưa đủ 6 giây
    await wait(1500);
    expect(screen.queryByText('Bạn Một gửi lời chào')).toBeNull();
  });

  it('toast mới hiện sau 4 giây vẫn được hiện đủ 6 giây (không bị hẹn giờ của toast cũ tắt sớm)', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    renderApp('/');
    await feedLoaded();
    notify('t1', 'toast thứ nhất');
    await wait(4000);
    notify('t2', 'toast thứ hai');
    expect(await screen.findByText('Bạn Một toast thứ hai')).toBeTruthy();
    await wait(2500); // hẹn giờ của toast thứ nhất lẽ ra hết ở đây (giây thứ 6)
    expect(screen.getByText('Bạn Một toast thứ hai')).toBeTruthy();
    await wait(4000); // toast thứ hai đã hiện được 6,5 giây
    expect(screen.queryByText('Bạn Một toast thứ hai')).toBeNull();
  });
});
