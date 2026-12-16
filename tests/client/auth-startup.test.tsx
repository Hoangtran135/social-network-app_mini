// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, screen, waitFor } from './harness';
import { apiModule, db } from './fakeServer';

// Mở app khi đã có token: chỉ khi server từ chối token (401) mới đăng xuất.
// Lỗi tạm thời (mất mạng, server bận 429 / 500) thì giữ đăng nhập và cho bấm "Thử lại".

beforeEach(() => installBrowserStubs());

describe('Kiểm tra đăng nhập lúc mở app', () => {
  it('server lỗi tạm thời → hiện "Không kết nối được", vẫn giữ token; bấm Thử lại → vào bảng tin', async () => {
    const { user, location } = renderApp('/', { seed: () => void db.failNext.add('GET /auth/me') });
    expect((await screen.findByRole('alert')).textContent).toContain('Không kết nối được tới máy chủ');
    expect(apiModule.getToken()).toBe('token-u1'); // không bị đăng xuất oan
    expect(location()).toBe('/');

    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await feedLoaded();
    expect(screen.queryByText('Không kết nối được tới máy chủ')).toBeNull();
  });

  it('token hết hạn (401) → bỏ token và chuyển về trang đăng nhập', async () => {
    const { location } = renderApp('/', { seed: () => void (db.tokenExpired = true) });
    await waitFor(() => expect(location()).toBe('/login'));
    expect(apiModule.getToken()).toBeNull();
    expect(screen.queryByText('Không kết nối được tới máy chủ')).toBeNull();
  });
});
