// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, screen, waitFor, fireEvent, triggerInfiniteScroll } from './harness';
import { db, calls } from './fakeServer';

// Thanh story lướt tới đâu tải tới đó: lần đầu 20 story, lướt (hoặc xem) gần hết thì tải trang kế.

beforeEach(() => installBrowserStubs());

/** Thay story mẫu bằng 45 story → 3 trang (20 + 20 + 5). */
function seed45Stories() {
  const sample = db.stories[0];
  db.stories = Array.from({ length: 45 }, (_, i) => ({ ...sample, id: `tin${i}`, textContent: `Tin số ${i}` }));
}

const cards = () => screen.getAllByRole('button', { name: /^Xem tin của/ });
const storyRequests = () => calls.filter((call) => call.method === 'GET' && call.path.startsWith('/stories'));

describe('Tải story từng trang', () => {
  it('mở trang chủ chỉ tải 20 story; lướt tới cuối thì tải tiếp cho tới khi hết', async () => {
    renderApp('/', { seed: seed45Stories });
    await feedLoaded();
    await waitFor(() => expect(cards()).toHaveLength(20));

    triggerInfiniteScroll();
    await waitFor(() => expect(cards()).toHaveLength(40));
    triggerInfiniteScroll();
    await waitFor(() => expect(cards()).toHaveLength(45));
    expect(screen.queryByRole('status', { name: 'Đang tải thêm tin' })).toBeNull(); // hết story thì bỏ thẻ chờ
  });

  it('tải trang kế bị lỗi: giữ nguyên các story đang có, vẫn còn thẻ chờ để thử lại', async () => {
    renderApp('/', { seed: seed45Stories });
    await feedLoaded();
    await waitFor(() => expect(cards()).toHaveLength(20));
    db.failNext.add('GET /stories');
    const before = storyRequests().length;
    triggerInfiniteScroll();
    await waitFor(() => expect(storyRequests().length).toBeGreaterThan(before));
    expect(cards()).toHaveLength(20);
    expect(screen.getByRole('status', { name: 'Đang tải thêm tin' })).toBeTruthy();
  });

  it('xem gần hết story đã tải thì trình xem tự tải thêm, xem tiếp được story thứ 21', async () => {
    const { user } = renderApp('/', { seed: seed45Stories });
    await feedLoaded();
    await waitFor(() => expect(cards()).toHaveLength(20));
    await user.click(cards()[18]);
    await waitFor(() => expect(cards()).toHaveLength(40));
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    const dialog = screen.getByRole('dialog', { name: 'Xem tin' });
    await waitFor(() => expect(dialog.textContent).toContain('Tin số 20'));
  });
});
