// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, screen, waitFor, within } from './harness';
import { readStored, removeStored, writeStored } from '../../src/utils/localStore';
import { MAX_RECENT_SEARCHES, addRecentSearch, clearRecentSearches, loadRecentSearches, removeRecentSearch } from '../../src/utils/recentSearches';

// Lịch sử tìm kiếm gần đây (lưu trên trình duyệt) và hàm đọc / ghi localStorage dùng chung.

beforeEach(() => installBrowserStubs());
afterEach(() => vi.restoreAllMocks());

describe('localStore: đọc / ghi localStorage an toàn', () => {
  it('ghi rồi đọc lại được; chưa có thì trả giá trị mặc định; xoá xong thì về mặc định', () => {
    expect(readStored('k', 'mặc định')).toBe('mặc định');
    writeStored('k', { a: 1 });
    expect(readStored('k', null)).toEqual({ a: 1 });
    removeStored('k');
    expect(readStored('k', 'mặc định')).toBe('mặc định');
  });

  it('dữ liệu hỏng (không phải JSON) → trả giá trị mặc định', () => {
    localStorage.setItem('k', '{hỏng');
    expect(readStored('k', [])).toEqual([]);
  });

  it('trình duyệt chặn localStorage → không văng lỗi', () => {
    const blocked = () => {
      throw new Error('blocked');
    };
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    expect(readStored('k', 'mặc định')).toBe('mặc định');
    expect(() => writeStored('k', 1)).not.toThrow();
    expect(() => removeStored('k')).not.toThrow();
  });
});

describe('recentSearches: quy tắc của lịch sử', () => {
  it('mới nhất đứng đầu, không lặp (không phân biệt hoa thường), tối đa 8 mục', () => {
    addRecentSearch('u1', 'mèo');
    addRecentSearch('u1', 'chó');
    expect(addRecentSearch('u1', 'MÈO')).toEqual(['MÈO', 'chó']);
    for (let i = 1; i <= 10; i++) addRecentSearch('u1', `từ ${i}`);
    const list = loadRecentSearches('u1');
    expect(list).toHaveLength(MAX_RECENT_SEARCHES);
    expect(list[0]).toBe('từ 10');
  });

  it('mỗi tài khoản một danh sách; xoá một mục / xoá hết', () => {
    addRecentSearch('u1', 'a');
    addRecentSearch('u1', 'b');
    addRecentSearch('u2', 'của người khác');
    expect(removeRecentSearch('u1', 'a')).toEqual(['b']);
    clearRecentSearches('u1');
    expect(loadRecentSearches('u1')).toEqual([]);
    expect(loadRecentSearches('u2')).toEqual(['của người khác']);
  });

  it('dữ liệu lạ trong localStorage → bỏ qua phần không hợp lệ', () => {
    localStorage.setItem('recentSearches:u1', '{"không":"phải mảng"}');
    expect(loadRecentSearches('u1')).toEqual([]);
    localStorage.setItem('recentSearches:u1', '["hợp lệ", 5, null]');
    expect(loadRecentSearches('u1')).toEqual(['hợp lệ']);
  });
});

describe('Ô tìm kiếm: "Tìm kiếm gần đây"', () => {
  const searchbox = () => screen.findByRole('searchbox', { name: 'Tìm kiếm trên SocialNet' });
  const recentList = () => screen.queryByRole('list', { name: 'Tìm kiếm gần đây' });

  it('chưa tìm gì → bấm vào ô không hiện lịch sử', async () => {
    const { user } = renderApp('/');
    await user.click(await searchbox());
    expect(recentList()).toBeNull();
  });

  it('tìm bằng Enter hoặc "Xem tất cả" → được ghi vào lịch sử; bấm vào ô trống thì hiện lại, mới nhất trước', async () => {
    const { user } = renderApp('/');
    const input = await searchbox();
    await user.type(input, 'Bạn{Enter}');
    await user.type(input, 'Nhóm');
    await user.click(await screen.findByRole('link', { name: /Xem tất cả kết quả cho "Nhóm"/ }));

    await user.click(input);
    const items = within(recentList()!).getAllByRole('listitem');
    expect(items.map((li) => li.textContent)).toEqual(['Nhóm', 'Bạn']);
    expect(loadRecentSearches('u1')).toEqual(['Nhóm', 'Bạn']);
  });

  it('bấm một mục → mở trang kết quả của từ khoá đó', async () => {
    addRecentSearch('u1', 'mèo con');
    const { user, location } = renderApp('/');
    await user.click(await searchbox());
    await user.click(within(recentList()!).getByRole('button', { name: 'mèo con' }));
    await waitFor(() => expect(location()).toBe(`/search?q=${encodeURIComponent('mèo con')}`));
    expect(recentList()).toBeNull(); // bảng đã đóng
  });

  it('bấm X → bỏ một mục; "Xoá tất cả" → lịch sử biến mất', async () => {
    addRecentSearch('u1', 'cũ');
    addRecentSearch('u1', 'mới');
    const { user } = renderApp('/');
    await user.click(await searchbox());
    await user.click(screen.getByRole('button', { name: 'Xoá "mới" khỏi lịch sử' }));
    expect(within(recentList()!).getAllByRole('listitem')).toHaveLength(1);
    expect(loadRecentSearches('u1')).toEqual(['cũ']);

    await user.click(screen.getByRole('button', { name: 'Xoá tất cả' }));
    expect(recentList()).toBeNull();
    expect(loadRecentSearches('u1')).toEqual([]);
  });

  it('đang gõ thì hiện gợi ý tìm kiếm, không hiện lịch sử', async () => {
    addRecentSearch('u1', 'cũ');
    const { user } = renderApp('/');
    await user.type(await searchbox(), 'Bạn');
    expect(recentList()).toBeNull();
  });
});
