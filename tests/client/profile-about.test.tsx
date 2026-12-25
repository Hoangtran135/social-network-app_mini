// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, screen, within } from './harness';
import { db } from './fakeServer';

// Tab Giới thiệu của trang cá nhân: tiểu sử nổi bật, lưới 2 cột các mục có biểu tượng.

beforeEach(() => installBrowserStubs());

describe('Tab Giới thiệu', () => {
  it('có tiêu đề "Giới thiệu", tiểu sử nổi bật và lưới các mục', async () => {
    const { user } = renderApp('/profile/u1');
    await user.click(await screen.findByRole('button', { name: 'Giới thiệu' }));
    const section = screen.getByRole('region', { name: 'Giới thiệu' });
    expect(within(section).getByRole('heading', { name: 'Giới thiệu', level: 2 })).toBeTruthy();
    expect(within(section).getByText('Tiểu sử')).toBeTruthy();
    expect(within(section).getByText('Mối quan hệ')).toBeTruthy();
  });

  it('chưa có tiểu sử → "Chưa cập nhật"; xem trang người khác thì không hiện email', async () => {
    const { user } = renderApp('/profile/f1', {
      seed: () => {
        Object.assign(db.users[1], { bio: undefined, email: 'ban1@example.com' });
      },
    });
    await user.click(await screen.findByRole('button', { name: 'Giới thiệu' }));
    const section = screen.getByRole('region', { name: 'Giới thiệu' });
    expect(within(section).getAllByText('Chưa cập nhật').length).toBeGreaterThanOrEqual(1);
    expect(within(section).queryByText('ban1@example.com')).toBeNull();
  });
});
