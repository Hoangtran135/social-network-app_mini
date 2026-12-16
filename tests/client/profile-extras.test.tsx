// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, screen, waitFor, within } from './harness';
import { db, calls } from './fakeServer';
import { formatBirthday, todayMonthDay } from '../../src/utils/profileInfo';

// Hồ sơ: ngày sinh, tình trạng mối quan hệ, thẻ "Sinh nhật hôm nay".

beforeEach(() => installBrowserStubs());

/** Cho người bạn f1 các thông tin hồ sơ (chạy trước khi app tải dữ liệu). */
const giveFriendOne = (info: { birthday?: string; relationship?: 'married' }) => () => {
  const friend = db.users.find((u) => u.id === 'f1')!;
  Object.assign(friend, info);
};

describe('Tiện ích hồ sơ', () => {
  it('formatBirthday: "03-15" → "15 tháng 3"; todayMonthDay luôn có 2 chữ số', () => {
    expect(formatBirthday('03-15')).toBe('15 tháng 3');
    expect(formatBirthday('12-01')).toBe('1 tháng 12');
    expect(todayMonthDay(new Date(2026, 0, 5))).toBe('01-05');
  });
});

describe('Sửa ngày sinh và tình trạng mối quan hệ', () => {
  it('nhập ngày sinh + chọn tình trạng → gửi lên server; trang cá nhân hiện tình trạng mới', async () => {
    const { user } = renderApp('/settings/profile');
    const dateInput = await screen.findByLabelText('Ngày sinh');
    await user.type(dateInput, '2000-03-15');
    await user.selectOptions(screen.getByLabelText('Tình trạng mối quan hệ'), 'single');
    await user.click(screen.getByRole('button', { name: /Lưu thay đổi/ }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH' && c.path === '/users/me')?.body).toMatchObject({ birthDate: '2000-03-15', relationship: 'single' }));
    // Lưu xong chuyển sang trang cá nhân, hiện tình trạng vừa chọn
    expect(await screen.findByText('Độc thân')).toBeTruthy();
  });

  it('đã có thông tin thì ô nhập hiện sẵn; chọn "Không hiển thị" → gửi chuỗi rỗng', async () => {
    const { user } = renderApp('/settings/profile', { seed: () => void Object.assign(db.me, { birthDate: '1999-12-01', relationship: 'married' }) });
    expect(((await screen.findByLabelText('Ngày sinh')) as HTMLInputElement).value).toBe('1999-12-01');
    await user.selectOptions(screen.getByLabelText('Tình trạng mối quan hệ'), '');
    await user.click(screen.getByRole('button', { name: /Lưu thay đổi/ }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH' && c.path === '/users/me')?.body).toMatchObject({ birthDate: '1999-12-01', relationship: '' }));
  });
});

describe('Hiển thị trên trang cá nhân', () => {
  it('thẻ Giới thiệu và tab Giới thiệu hiện sinh nhật (không có năm) và tình trạng', async () => {
    const { user } = renderApp('/profile/f1', { seed: giveFriendOne({ birthday: '07-20', relationship: 'married' }) });
    expect(await screen.findByText('Sinh nhật 20 tháng 7')).toBeTruthy();
    expect(screen.getByText('Đã kết hôn')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Giới thiệu/ }));
    expect(screen.getByText('20 tháng 7')).toBeTruthy();
  });

  it('chưa có thông tin nào → câu nhắc "Chưa có thông tin giới thiệu."', async () => {
    renderApp('/profile/f2');
    expect(await screen.findByText('Chưa có thông tin giới thiệu.')).toBeTruthy();
  });
});

describe('Thẻ "Sinh nhật hôm nay"', () => {
  it('bạn bè có sinh nhật hôm nay → hiện thẻ; bấm "Chúc mừng" mở cửa sổ chat với người đó', async () => {
    const { user } = renderApp('/', { seed: giveFriendOne({ birthday: todayMonthDay() }) });
    await feedLoaded();
    const card = await screen.findByLabelText('Sinh nhật hôm nay');
    expect(within(card).getByText('Bạn Một')).toBeTruthy();
    await user.click(within(card).getByRole('button', { name: 'Chúc mừng' }));
    expect(await screen.findByPlaceholderText('Nhập tin nhắn...')).toBeTruthy();
  });

  it('không ai sinh nhật hôm nay → không có thẻ', async () => {
    renderApp('/', { seed: giveFriendOne({ birthday: '02-30' }) });
    await feedLoaded();
    expect(screen.queryByLabelText('Sinh nhật hôm nay')).toBeNull();
  });
});
