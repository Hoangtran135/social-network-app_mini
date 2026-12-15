// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, screen, act } from './harness';
import { serverEmit } from './fakeServer';

// Nhóm & fanpage đa dạng (thăm dò, ghim, bài thông báo, chủ đề + gợi ý, đánh giá, liên hệ / CTA), xu hướng, cử chỉ gửi lên để gợi ý, realtime.

beforeEach(() => {
  installBrowserStubs();
});


describe('Đồng bộ đã đọc thông báo giữa các tab', () => {
  it('notifications:read { id } → tắt chấm của thông báo đó; { all } → tắt hết', async () => {
    renderApp('/notifications');
    await screen.findByText('Bạn có 2 thông báo chưa đọc');
    act(() => serverEmit('notifications:read', { id: 'n1' }));
    expect(await screen.findByText('Bạn có 1 thông báo chưa đọc')).toBeTruthy();
    act(() => serverEmit('notifications:read', { all: true }));
    expect(await screen.findByText('Tất cả thông báo đã được đọc')).toBeTruthy();
  });
});
