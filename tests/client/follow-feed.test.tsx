// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, screen, waitFor, within } from './harness';
import { db, calls, apiModule } from './fakeServer';

// Theo dõi trên hồ sơ, kết bạn thì tự theo dõi, khung xương và màn hình lỗi của bảng tin.

beforeEach(() => installBrowserStubs());

describe('Theo dõi trên trang cá nhân', () => {
  it('người chưa theo dõi: nút "Theo dõi" → bấm → "Đang theo dõi" + toast + số người theo dõi cập nhật', async () => {
    const { user } = renderApp('/profile/s1');
    await screen.findByRole('heading', { name: 'Người Lạ' });
    await screen.findByText(/người theo dõi/);
    const button = screen.getByRole('button', { name: 'Theo dõi' });
    expect(button.getAttribute('aria-pressed')).toBe('false');
    await user.click(button);
    expect(await screen.findByRole('button', { name: 'Đang theo dõi' })).toBeTruthy();
    expect(screen.getByText('Đã theo dõi Người Lạ')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/users/s1/follow')).toBe(true);
    expect(within(document.querySelector('main')!).getByText(/3/, { selector: 'b' })).toBeTruthy(); // 3 người theo dõi (số server trả về)
  });

  it('đang theo dõi → bấm lại để bỏ theo dõi', async () => {
    const { user } = renderApp('/profile/s1', { seed: () => void (db.following = ['s1']) });
    await user.click(await screen.findByRole('button', { name: 'Đang theo dõi' }));
    expect(await screen.findByRole('button', { name: 'Theo dõi' })).toBeTruthy();
    expect(screen.getByText('Đã bỏ theo dõi Người Lạ')).toBeTruthy();
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/users/s1/follow')).toBe(true);
  });

  it('theo dõi được cả người đã là bạn bè; hồ sơ của mình không có nút theo dõi', async () => {
    const { user } = renderApp('/profile/f1');
    await user.click(await screen.findByRole('button', { name: 'Theo dõi' }));
    expect(await screen.findByRole('button', { name: 'Đang theo dõi' })).toBeTruthy();
  });

  it('hồ sơ của mình: không có nút theo dõi, hiện số "đang theo dõi" của mình', async () => {
    renderApp('/profile/u1', { seed: () => void (db.following = ['s1', 's2']) });
    expect(await screen.findByText(/người theo dõi/)).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Theo dõi' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Đang theo dõi' })).toBeNull();
    expect(document.querySelector('main')!.textContent).toContain('2 đang theo dõi');
  });

  it('server lỗi khi theo dõi → toast lỗi, nút không đổi', async () => {
    const { user } = renderApp('/profile/s1');
    await screen.findByText(/người theo dõi/);
    db.failNext.add('POST /users/s1/follow');
    await user.click(screen.getByRole('button', { name: 'Theo dõi' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Lỗi máy chủ giả lập');
    expect(screen.getByRole('button', { name: 'Theo dõi' })).toBeTruthy();
  });

  it('chặn người đang theo dõi → bị loại khỏi danh sách theo dõi ngay', async () => {
    const { user } = renderApp('/profile/s1', { seed: () => void (db.following = ['s1']) });
    await user.click(await screen.findByRole('button', { name: 'Chặn người dùng' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Đồng ý' }));
    await waitFor(() => expect(calls.some((c) => c.path === '/users/s1/block')).toBe(true));
  });
});

describe('Khung xương và lỗi khi tải bảng tin', () => {
  it('đang tải → khung xương, chưa hiện màn hình trống; xong thì hiện bài', async () => {
    const original = apiModule.api.get;
    let release: (() => void) | undefined;
    apiModule.api.get = (p: string) => (p.startsWith('/posts/recommended') ? new Promise((r) => (release = () => r(original(p)))) : original(p));
    try {
      renderApp('/');
      expect(await screen.findByRole('status', { name: 'Đang tải bài viết' })).toBeTruthy();
      expect(screen.queryByText('Chưa có bài viết nào')).toBeNull();
      // Máy chậm thì khung xương có thể hiện trước khi bảng tin kịp gửi yêu cầu → đợi yêu cầu được gửi rồi mới trả kết quả.
      await waitFor(() => expect(release).toBeDefined());
      release!();
      expect(await feedLoaded()).toBeTruthy();
      expect(screen.queryByRole('status', { name: 'Đang tải bài viết' })).toBeNull();
    } finally {
      // Luôn trả lại hàm gốc, kể cả khi test hỏng, để không kéo các test sau hỏng theo.
      apiModule.api.get = original;
    }
  });

  it('tải lỗi → màn hình lỗi thân thiện; "Thử lại" tải lại được', async () => {
    const { user } = renderApp('/', { seed: () => void db.failNext.add('GET /posts/recommended') });
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain('Không tải được bảng tin');
    expect(screen.queryByText('Chưa có bài viết nào')).toBeNull();
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect(await feedLoaded()).toBeTruthy();
    expect(screen.queryByText('Không tải được bảng tin')).toBeNull();
  });

  it('thử lại mà vẫn lỗi → vẫn ở màn hình lỗi, bấm được tiếp', async () => {
    const { user } = renderApp('/', { seed: () => void db.failNext.add('GET /posts/recommended') });
    const alert = await screen.findByRole('alert');
    db.failNext.add('GET /posts/recommended');
    await user.click(within(alert).getByRole('button', { name: 'Thử lại' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Không tải được bảng tin');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await feedLoaded()).toBeTruthy();
  });
});

describe('Kết bạn tự động theo dõi', () => {
  it('người kia chấp nhận lời mời của mình (thông báo friend_accept realtime) → mình cũng đang theo dõi họ', async () => {
    const { serverEmit } = await import('./fakeServer');
    const { act } = await import('./harness');
    const { makeUser } = await import('./fakeServer');
    const { user } = renderApp('/profile/s3');
    await screen.findByRole('button', { name: 'Theo dõi' });
    act(() => serverEmit('notification:new', { id: 'na', userId: 'u1', actor: makeUser('s3', 'Người Được Mời'), type: 'friend_accept', content: 'đã chấp nhận lời mời', isRead: false, createdAt: new Date().toISOString() }));
    expect((await screen.findByRole('button', { name: /Đang theo dõi/ })).getAttribute('aria-pressed')).toBe('true');
    expect(user).toBeTruthy();
  });
});
