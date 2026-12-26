// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import React from 'react';
import { render } from '@testing-library/react';
import { MemoryRouter, useNavigate } from 'react-router-dom';
import { AppProviders, AppRoutes } from '../../src/App';
import { installBrowserStubs, renderApp, screen, waitFor, within, fireEvent, act, userEvent } from './harness';
import { db, calls, apiModule, resetDb, setLoggedIn } from './fakeServer';
import { postHref, snippet } from '../../src/utils/searchFormat';
import type { GroupEvent, Post } from '../../src/types';

// Tìm kiếm tổng hợp ở giao diện: ô tìm trên Navbar (gợi ý người + nhóm + trang + bài viết), trang /search (cột bộ lọc trái,
// bài viết dạng thẻ đầy đủ, video, sự kiện, xem thêm kết quả), trang xem một bài (/post/:id).
// Dữ liệu mặc định có: bạn bè f1 "Bạn Một", f2 "Bạn Hai"; người lạ s1 "Người Lạ"; nhóm "Nhóm Công Khai" (tôi là chủ); trang "Trang Công Nghệ"...

beforeEach(() => installBrowserStubs());

const searchbox = () => screen.findByRole('searchbox', { name: 'Tìm kiếm trên SocialNet' });
/** Khung chứa ô tìm kiếm + bảng gợi ý (để không nhầm với liên kết cùng tên ở bảng tin). */
const box = () => screen.getByRole('search').parentElement as HTMLElement;
const groupPost = (id: string, content: string): Post => ({ id, author: db.users.find((u) => u.id === 'f1')!, content, privacy: 'only_me', createdAt: new Date().toISOString(), reactions: [], commentsCount: 0, sharesCount: 0, groupId: 'g1', groupName: 'Nhóm Công Khai', groupStatus: 'approved' });
/** Seed bài viết: nhận các hàm tạo bài để chúng chạy SAU khi renderApp dựng lại db. */
const seedPosts = (...makers: (() => Post)[]) => () => void db.posts.push(...makers.map((make) => make()));
/** Mục kết quả "Mọi người" trên trang /search (tên người còn xuất hiện ở thẻ bài, danh sách bạn bè...). */
const peopleSection = () => screen.findByRole('region', { name: 'Mọi người' });
/** Nút chọn loại kết quả ở cột bộ lọc. */
const typeButton = (name: string) => within(screen.getByRole('group', { name: 'Loại kết quả' })).getByRole('button', { name: new RegExp(name) });

describe('postHref / snippet', () => {
  const base = { id: 'p1', content: '', author: { id: 'u', name: 'U', username: 'u', avatar: '' }, privacy: 'public', createdAt: '', reactions: [], commentsCount: 0, sharesCount: 0 } as unknown as Post;
  it('postHref: reel → mục Reels; mọi bài khác (kể cả bài nhóm, bài của Trang) → mở thẳng bài đó', () => {
    expect(postHref({ ...base, groupId: 'g9' })).toBe('/post/p1');
    expect(postHref({ ...base, kind: 'reel' })).toBe('/reels?reel=p1');
    expect(postHref({ ...base, pageId: 'pg9' })).toBe('/post/p1');
    expect(postHref(base)).toBe('/post/p1');
  });
  it('snippet: ngắn thì giữ nguyên (gộp khoảng trắng); dài thì cắt quanh từ khoá và thêm "…"', () => {
    expect(snippet('  xin   chào\nbạn ', 'x')).toBe('xin chào bạn');
    const long = `${'a '.repeat(100)}TỪKHOÁ ${'b '.repeat(100)}`;
    const out = snippet(long, 'từkhoá', 60);
    expect(out).toContain('TỪKHOÁ');
    expect(out.startsWith('…')).toBe(true);
    expect(out.endsWith('…')).toBe(true);
    expect(out.length).toBeLessThanOrEqual(62);
    expect(snippet('x'.repeat(300), 'khongco', 50)).toBe(`${'x'.repeat(50)}…`); // không có từ khoá → cắt từ đầu
    expect(snippet(`${'x'.repeat(300)} cuoi`, '#cuoi', 50).endsWith('cuoi')).toBe(true); // bỏ dấu # khi tìm vị trí
  });
});

describe('Ô tìm kiếm trên Navbar', () => {
  it('gõ → hiện gợi ý theo nhóm: Mọi người, Nhóm, Trang, Bài viết, kèm lý do', async () => {
    const { user } = renderApp('/', { seed: seedPosts(() => groupPost('gpx', 'Bài trong nhóm về công nghệ')) });
    await user.type(await searchbox(), 'công');
    // chỉ tìm trong khung gợi ý: bài nhóm của nhóm mình tham gia cũng đang hiện trên bảng tin phía sau
    expect(await within(box()).findByText('Nhóm Công Khai')).toBeTruthy(); // nhóm
    expect(within(box()).getByText('Nhóm của bạn')).toBeTruthy(); // lý do
    expect(within(box()).getByText('Trang Công Nghệ')).toBeTruthy(); // trang
    expect(within(box()).getByText('Bài trong nhóm về công nghệ')).toBeTruthy(); // bài viết
    expect(calls.some((c) => c.path === `/search?q=${encodeURIComponent('công')}&type=all`)).toBe(true);
  });

  it('người: bạn bè có chip "Bạn bè" và lên trước người lạ', async () => {
    const { user } = renderApp('/');
    await user.type(await searchbox(), 'Bạn');
    const friend = await within(box()).findByRole('link', { name: /^Bạn Một/ });
    expect(within(friend).getByText('Bạn bè')).toBeTruthy();
    expect(within(box()).queryByRole('link', { name: /^Người Lạ/ })).toBeNull();
  });

  it('mỗi loại là liên kết đúng đích', async () => {
    const { user } = renderApp('/', { seed: seedPosts(() => groupPost('gpx', 'Bài về Công nghệ'), () => ({ ...groupPost('gpy', 'Bài thường Công nghệ'), groupId: undefined, groupName: undefined, groupStatus: undefined, privacy: 'public' })) });
    await user.type(await searchbox(), 'Công');
    const href = async (name: RegExp | string) => (await screen.findByRole('link', { name })).getAttribute('href');
    expect(await href(/Trang Công Nghệ/)).toBe('/pages/pg1');
    expect(await href(/Bài về Công nghệ/)).toBe('/post/gpx'); // mở thẳng bài, không chỉ mở trang nhóm
    expect(await href(/Bài thường Công nghệ/)).toBe('/post/gpy');
  });

  it('"Xem tất cả kết quả" và phím Enter đều mở trang /search; sau đó ô tìm được xoá', async () => {
    const { user, location } = renderApp('/');
    const input = await searchbox();
    await user.type(input, 'Bạn');
    await user.click(await screen.findByRole('link', { name: /Xem tất cả kết quả cho "Bạn"/ }));
    expect(location()).toBe('/search?q=B%E1%BA%A1n');
    expect((input as HTMLInputElement).value).toBe('');
    await user.type(input, 'Nhóm{Enter}');
    await waitFor(() => expect(location()).toBe(`/search?q=${encodeURIComponent('Nhóm')}`));
  });

  it('Enter khi ô trống → không làm gì', async () => {
    const { user, location } = renderApp('/');
    await user.type(await searchbox(), '   {Enter}');
    expect(location()).toBe('/');
  });

  it('không có kết quả → thông báo, không có liên kết "Xem tất cả"', async () => {
    const { user } = renderApp('/');
    await user.type(await searchbox(), 'khongcogi');
    expect((await screen.findByText(/Không tìm thấy "khongcogi"/)).textContent).toContain('khongcogi');
    expect(screen.queryByRole('link', { name: /Xem tất cả kết quả/ })).toBeNull();
  });

  it('chỉ có nhóm khớp → chỉ hiện mục Nhóm (không có tiêu đề các mục rỗng)', async () => {
    const { user } = renderApp('/');
    await user.type(await searchbox(), 'Riêng Tư');
    await screen.findByText('Nhóm Riêng Tư');
    expect(screen.getAllByText('Nhóm', { selector: 'p' })).toHaveLength(1);
    expect(screen.queryByText('Mọi người', { selector: 'p' })).toBeNull();
    expect(screen.queryByText('Trang', { selector: 'p' })).toBeNull();
  });
});

describe('Trang /search', () => {
  it('chưa có từ khoá → hướng dẫn nhập', async () => {
    renderApp('/search');
    expect(await screen.findByText('Nhập từ khoá để tìm kiếm')).toBeTruthy();
    expect(calls.some((c) => c.path.startsWith('/search'))).toBe(false);
  });

  it('tab "Tất cả": đủ 4 mục; mỗi mục có kết quả đúng', async () => {
    renderApp('/search?q=công', { seed: seedPosts(() => groupPost('gpx', 'Bài về công nghệ mới')) });
    expect(await screen.findByRole('heading', { name: 'Kết quả cho "công"' })).toBeTruthy();
    expect(await screen.findByText('Nhóm Công Khai')).toBeTruthy();
    expect(screen.getByText('Trang Công Nghệ')).toBeTruthy();
    expect(screen.getByText('Bài về công nghệ mới')).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Nhóm' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Trang' })).toBeTruthy();
    expect(screen.getByRole('heading', { name: 'Bài viết' })).toBeTruthy();
    expect(calls.some((c) => c.path === `/search?q=${encodeURIComponent('công')}&type=all`)).toBe(true);
  });

  it('chuyển tab → gọi lại với đúng type, cập nhật đường dẫn, chỉ hiện loại đó', async () => {
    const { user, location } = renderApp('/search?q=Nhóm');
    await screen.findByText('Nhóm Công Khai');
    await user.click(typeButton('Trang'));
    await waitFor(() => expect(location()).toBe(`/search?q=${encodeURIComponent('Nhóm')}&tab=pages`));
    expect(await screen.findByText(/Không tìm thấy kết quả cho "Nhóm"/)).toBeTruthy(); // không có trang tên "Nhóm"
    expect(calls.some((c) => c.path.includes('&type=pages&limit=20&skip=0'))).toBe(true);
    await user.click(typeButton('Nhóm'));
    expect(await screen.findByText('Nhóm Công Khai')).toBeTruthy();
    await user.click(typeButton('Tất cả'));
    await waitFor(() => expect(location()).toBe(`/search?q=${encodeURIComponent('Nhóm')}`));
  });

  it('mở thẳng một tab qua ?tab=; tab lạ → coi như "Tất cả"', async () => {
    renderApp('/search?q=Bạn&tab=people');
    expect(await within(await peopleSection()).findByText('Bạn Một')).toBeTruthy();
    expect(typeButton('Mọi người').getAttribute('aria-pressed')).toBe('true');
    expect(calls.some((c) => c.path.includes('&type=people'))).toBe(true);
  });

  it('tab lạ → "Tất cả"', async () => {
    renderApp('/search?q=Bạn&tab=banana');
    await within(await peopleSection()).findByText('Bạn Một');
    expect(typeButton('Tất cả').getAttribute('aria-pressed')).toBe('true');
  });

  it('kết quả người có lý do "Bạn bè"; bài viết hiện đủ lý do', async () => {
    renderApp('/search?q=Bạn');
    const people = await peopleSection();
    await within(people).findByText('Bạn Một');
    expect(within(people).getAllByText('Bạn bè').length).toBeGreaterThan(0);
  });

  it('bài viết trong nhóm đã tham gia xuất hiện; bài trong nhóm chưa tham gia thì không', async () => {
    renderApp('/search?q=kín', {
      seed: seedPosts(() => groupPost('a', 'Nội dung kín trong nhóm của tôi'), () => ({ ...groupPost('b', 'Nội dung kín nhóm lạ'), groupId: 'g2', groupName: 'Nhóm Riêng Tư' })),
    });
    expect(await screen.findByText('Nội dung kín trong nhóm của tôi')).toBeTruthy();
    expect(screen.queryByText('Nội dung kín nhóm lạ')).toBeNull();
  });

  it('không có kết quả → màn hình trống', async () => {
    renderApp('/search?q=khongcogi');
    expect(await screen.findByText('Không tìm thấy kết quả cho "khongcogi"')).toBeTruthy();
  });

  it('lỗi tải → màn hình lỗi, "Thử lại" gọi lại', async () => {
    const { user } = renderApp('/search?q=Bạn', { seed: () => db.failNext.add('GET /search') });
    expect(await screen.findByText('Không tải được kết quả')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await within(await peopleSection()).findByText('Bạn Một')).toBeTruthy();
  });

  it('đổi từ khoá nhanh → kết quả của lần tìm cũ không ghi đè lần mới', async () => {
    const { user } = renderApp('/search?q=Bạn');
    await within(await peopleSection()).findByText('Bạn Một');
    await user.type(await searchbox(), 'Người{Enter}');
    await waitFor(async () => expect(within(await peopleSection()).queryByText('Bạn Một')).toBeNull());
    expect(within(await peopleSection()).getByText('Người Lạ')).toBeTruthy();
  });
});

describe('Trang /search — bố cục kiểu Facebook', () => {
  const day = 86_400_000;

  it('bài viết hiện bằng thẻ bài đầy đủ (thả cảm xúc ngay tại chỗ); tab "Tất cả" có nút "Xem tất cả" chuyển sang tab Bài viết', async () => {
    const { user, location } = renderApp('/search?q=người lạ');
    const card = (await screen.findByText('Bài của người lạ', { selector: 'p, div, span' })).closest('article')!;
    expect(within(card).getByRole('button', { name: /Thích/ })).toBeTruthy();
    const header = screen.getByRole('heading', { name: 'Bài viết' }).parentElement!;
    await user.click(within(header).getByRole('button', { name: 'Xem tất cả' }));
    await waitFor(() => expect(location()).toContain('&tab=posts'));
  });

  it('mục Mọi người ở tab "Tất cả" có "Xem tất cả" → tab Mọi người; ở tab riêng thì không còn nút này', async () => {
    const { user, location } = renderApp('/search?q=Bạn');
    await user.click(within(await peopleSection()).getByRole('button', { name: 'Xem tất cả' }));
    await waitFor(() => expect(location()).toBe(`/search?q=${encodeURIComponent('Bạn')}&tab=people`));
    expect(within(await peopleSection()).queryByRole('button', { name: 'Xem tất cả' })).toBeNull();
  });

  it('bộ lọc bài viết chỉ hiện ở tab Bài viết / Video; bật lọc → URL và API đều có tham số; "Xoá bộ lọc" bỏ hết', async () => {
    const { user, location } = renderApp('/search?q=bài');
    await screen.findByRole('heading', { name: 'Kết quả cho "bài"' });
    expect(screen.queryByRole('group', { name: 'Bộ lọc bài viết' })).toBeNull();
    await user.click(typeButton('Bài viết'));
    const filters = await screen.findByRole('group', { name: 'Bộ lọc bài viết' });
    await user.click(within(filters).getByRole('switch', { name: 'Bài viết mới đây' }));
    await waitFor(() => expect(location()).toContain('recent=1'));
    await user.click(within(filters).getByRole('switch', { name: 'Bài viết bạn đã xem' }));
    await user.selectOptions(within(filters).getByLabelText('Ngày đăng'), String(new Date().getFullYear()));
    await user.selectOptions(within(filters).getByLabelText('Bài viết từ'), 'me');
    await user.selectOptions(within(filters).getByLabelText('Vị trí được gắn thẻ'), 'Hà Nội');
    await waitFor(() =>
      expect(calls.some((c) => c.path.includes(`recent=1&seen=1&year=${new Date().getFullYear()}&from=me&location=`))).toBe(true)
    );
    expect(within(filters).getByRole('switch', { name: 'Bài viết mới đây' }).getAttribute('aria-checked')).toBe('true');
    // Lọc "của tôi" ở Hà Nội không có bài nào → gợi ý bỏ bớt bộ lọc
    expect(await screen.findByText('Thử bỏ bớt bộ lọc hoặc dùng từ khoá khác.')).toBeTruthy();
    await user.click(within(filters).getByRole('button', { name: 'Xoá bộ lọc' }));
    await waitFor(() => expect(location()).toBe(`/search?q=${encodeURIComponent('bài')}&tab=posts`));
    expect(within(filters).queryByRole('button', { name: 'Xoá bộ lọc' })).toBeNull();
  });

  it('đổi loại kết quả thì bộ lọc bài viết được đặt lại', async () => {
    const { user, location } = renderApp('/search?q=bài&tab=posts&recent=1&from=friends');
    await screen.findByRole('group', { name: 'Bộ lọc bài viết' });
    await user.click(typeButton('Video'));
    await waitFor(() => expect(location()).toBe(`/search?q=${encodeURIComponent('bài')}&tab=videos`));
  });

  it('tab Video: chỉ bài có video / reel, hiện bằng thẻ bài', async () => {
    const withVideo = (): Post => ({ id: 'v1', author: db.users.find((u) => u.id === 'f1')!, content: 'Clip leo núi', video: '/v.mp4', privacy: 'public', createdAt: new Date().toISOString(), reactions: [], commentsCount: 0, sharesCount: 0 });
    const textOnly = (): Post => ({ ...withVideo(), id: 'v2', content: 'Chữ leo núi', video: undefined });
    renderApp('/search?q=leo núi&tab=videos', { seed: seedPosts(withVideo, textOnly) });
    expect(await screen.findByText('Clip leo núi', { selector: 'p, div, span' })).toBeTruthy();
    expect(screen.queryByText('Chữ leo núi', { selector: 'p, div, span' })).toBeNull();
  });

  it('tab Sự kiện: ô ngày kiểu tờ lịch, giờ, nơi tổ chức, số người; bấm mở nhóm / trang tổ chức', async () => {
    const event = (id: string, extra: Partial<GroupEvent>): GroupEvent => ({ id, title: `Họp mặt ${id}`, description: '', location: '', startsAt: new Date(Date.now() + day).toISOString(), goingCount: 2, interestedCount: 1, myStatus: null, ended: false, ...extra });
    const seed = () => {
      db.events.g1 = [event('nhóm', { groupId: 'g1', location: 'Công viên' })];
      db.events.pg1 = [event('trang', { pageId: 'pg1', ended: true })];
    };
    const { user, location } = renderApp('/search?q=Họp mặt&tab=events', { seed });
    const fromGroup = await screen.findByRole('link', { name: 'Sự kiện Họp mặt nhóm' });
    expect(fromGroup.textContent).toContain('Nhóm Nhóm Công Khai · Công viên');
    expect(fromGroup.textContent).toContain('2 người sẽ tham gia · 1 người quan tâm');
    expect(fromGroup.textContent).toContain(`Th${new Date(Date.now() + day).getMonth() + 1}`);
    const fromPage = screen.getByRole('link', { name: 'Sự kiện Họp mặt trang' });
    expect(fromPage.textContent).toContain('Đã diễn ra · ');
    expect(fromPage.textContent).toContain('Trang Trang Công Nghệ');
    await user.click(fromPage);
    await waitFor(() => expect(location()).toBe('/pages/pg1'));
  });

  it('đủ 20 kết quả → "Xem thêm kết quả" tải trang kế (skip=20) và nối thêm; tải lỗi thì báo, giữ kết quả cũ', async () => {
    const many = () => {
      for (let i = 0; i < 25; i++) db.users.push({ ...db.users.find((u) => u.id === 's1')!, id: `x${i}`, name: `Người Mẫu ${i}`, username: `mau${i}` });
    };
    const { user } = renderApp('/search?q=Người Mẫu&tab=people', { seed: many });
    const people = await peopleSection();
    await waitFor(() => expect(within(people).getAllByRole('link')).toHaveLength(20));
    db.failNext.add('GET /search');
    await user.click(screen.getByRole('button', { name: 'Xem thêm kết quả' }));
    expect(await screen.findByText('Không tải thêm được kết quả. Bạn thử lại nhé.')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Xem thêm kết quả' }));
    await waitFor(async () => expect(within(await peopleSection()).getAllByRole('link')).toHaveLength(25));
    expect(calls.some((c) => c.path.includes('&limit=20&skip=20'))).toBe(true);
    expect(screen.queryByRole('button', { name: 'Xem thêm kết quả' })).toBeNull();
  });

  it('bài trong kết quả bị xoá ở nơi khác thì biến khỏi trang kết quả', async () => {
    const { user } = renderApp('/search?q=Bài của người lạ&tab=posts');
    await screen.findByText('Bài của người lạ', { selector: 'p, div, span' });
    fireEvent.click(screen.getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    await user.click(await screen.findByText(/Ẩn bài viết/));
    await waitFor(() => expect(screen.queryByText('Bài của người lạ', { selector: 'p, div, span' })).toBeNull());
  });
});

describe('Trang /search — đổi bộ lọc mượt và ít gọi API', () => {
  const filterSwitch = (name: string) => screen.findByRole('switch', { name });
  const resultText = (text: string) => screen.queryByText(text, { selector: 'p, div, span' });
  const searchCalls = () => calls.filter((c) => c.path.startsWith('/search?')).map((c) => c.path);
  /** Giữ lại câu trả lời của các request tìm kiếm có chứa `part`, tới khi gọi hàm trả về. */
  const holdSearch = (part: string) => {
    const realGet = apiModule.api.get;
    let release = () => {};
    const gate = new Promise<void>((resolve) => (release = resolve));
    vi.spyOn(apiModule.api, 'get').mockImplementation(async (path: string) => {
      const data = await realGet(path);
      if (path.startsWith('/search?') && path.includes(part)) await gate;
      return data;
    });
    return () => act(async () => release());
  };
  afterEach(() => vi.restoreAllMocks());

  it('đang tải bộ lọc mới: kết quả cũ vẫn trên màn hình (làm mờ), tải xong thì thay', async () => {
    const { user } = renderApp('/search?q=Bài của&tab=posts');
    await waitFor(() => expect(resultText('Bài của người lạ')).toBeTruthy());
    const release = holdSearch('from=friends');
    await user.selectOptions(screen.getByLabelText('Bài viết từ'), 'friends');
    await waitFor(() => expect(document.querySelector('[aria-busy="true"]')).toBeTruthy());
    expect(resultText('Bài của người lạ')).toBeTruthy();
    await release();
    await waitFor(() => expect(resultText('Bài của người lạ')).toBeNull());
    expect(resultText('Bài của bạn một')).toBeTruthy();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('kết quả cũ trống mà đang tải bộ lọc mới → chưa báo "Không tìm thấy"', async () => {
    const { user } = renderApp('/search?q=Bài của người lạ&tab=posts&from=friends');
    expect(await screen.findByText(/^Không tìm thấy kết quả/)).toBeTruthy();
    const release = holdSearch('type=posts');
    await user.click(screen.getByRole('button', { name: 'Xoá bộ lọc' }));
    await waitFor(() => expect(screen.queryByText(/^Không tìm thấy kết quả/)).toBeNull());
    await release();
    await waitFor(() => expect(resultText('Bài của người lạ')).toBeTruthy());
  });

  it('quay lại bộ lọc vừa xem → dùng kết quả đã nhớ; quá 1 phút thì tải lại', async () => {
    const { user } = renderApp('/search?q=Bài của&tab=posts');
    await waitFor(() => expect(resultText('Bài của người lạ')).toBeTruthy());
    const source = screen.getByLabelText('Bài viết từ');
    await user.selectOptions(source, 'friends');
    await waitFor(() => expect(resultText('Bài của người lạ')).toBeNull());
    const before = searchCalls().length;
    await user.selectOptions(source, '');
    await waitFor(() => expect(resultText('Bài của người lạ')).toBeTruthy());
    expect(searchCalls()).toHaveLength(before);

    const later = Date.now() + 61_000;
    vi.spyOn(Date, 'now').mockReturnValue(later);
    await user.selectOptions(source, 'friends');
    await waitFor(() => expect(searchCalls()).toHaveLength(before + 1));
  });

  it('đổi bộ lọc liên tục: câu trả lời về muộn của lựa chọn cũ bị bỏ', async () => {
    const { user } = renderApp('/search?q=Bài của&tab=posts');
    await waitFor(() => expect(resultText('Bài của người lạ')).toBeTruthy());
    const release = holdSearch('from=friends');
    const source = screen.getByLabelText('Bài viết từ');
    await user.selectOptions(source, 'friends');
    await user.selectOptions(source, '');
    await release();
    expect(resultText('Bài của người lạ')).toBeTruthy();
    expect(document.querySelector('[aria-busy="true"]')).toBeNull();
  });

  it('đang "Xem thêm" mà đổi bộ lọc → trang sau của bộ lọc cũ không bị nối vào kết quả mới', async () => {
    const strangerPosts = () => {
      const stranger = db.users.find((u) => u.id === 's1')!;
      for (let i = 0; i < 25; i++) {
        db.posts.push({ id: `many${i}`, author: stranger, content: `Leo núi ${i}.`, privacy: 'public', createdAt: new Date().toISOString(), reactions: [], commentsCount: 0, sharesCount: 0 });
      }
    };
    const { user } = renderApp('/search?q=Leo núi&tab=posts', { seed: strangerPosts });
    const more = await screen.findByRole('button', { name: 'Xem thêm kết quả' });
    const release = holdSearch('skip=20');
    await user.click(more);
    await user.selectOptions(screen.getByLabelText('Bài viết từ'), 'friends');
    expect(await screen.findByText(/^Không tìm thấy kết quả/)).toBeTruthy();
    await release();
    expect(resultText('Leo núi 24.')).toBeNull();
    expect(screen.getByText(/^Không tìm thấy kết quả/)).toBeTruthy();
  });

  it('bộ lọc mới tải lỗi → chỉ còn màn hình lỗi, không lẫn kết quả cũ; "Thử lại" tải được', async () => {
    const { user } = renderApp('/search?q=Bài của&tab=posts');
    await waitFor(() => expect(resultText('Bài của người lạ')).toBeTruthy());
    db.failNext.add('GET /search');
    await user.click(await filterSwitch('Bài viết mới đây'));
    expect(await screen.findByText('Không tải được kết quả')).toBeTruthy();
    expect(resultText('Bài của người lạ')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    await waitFor(() => expect(resultText('Bài của người lạ')).toBeTruthy());
  });

  it('bật / tắt bộ lọc không thêm mục lịch sử: Quay lại một lần là về trang trước trang tìm kiếm', async () => {
    const goBack = { current: () => {} };
    const BackProbe = () => {
      const navigate = useNavigate();
      goBack.current = () => navigate(-1);
      return null;
    };
    resetDb();
    setLoggedIn();
    render(
      <MemoryRouter initialEntries={['/saved', '/search?q=Bài của&tab=posts']} initialIndex={1}>
        <AppProviders>
          <AppRoutes />
          <BackProbe />
        </AppProviders>
      </MemoryRouter>
    );
    const user = userEvent.setup();
    await waitFor(() => expect(resultText('Bài của người lạ')).toBeTruthy());
    await user.click(await filterSwitch('Bài viết mới đây'));
    await user.click(await filterSwitch('Bài viết bạn đã xem'));
    await waitFor(() => expect(searchCalls().some((path) => path.includes('recent=1&seen=1'))).toBe(true));
    act(() => goBack.current());
    expect(await screen.findByRole('heading', { level: 1, name: 'Bài viết đã lưu' })).toBeTruthy();
  });
});

describe('Trang xem một bài (/post/:id)', () => {
  it('hiện thẻ bài viết đầy đủ; từ gợi ý của ô tìm kiếm bấm vào bài là mở được', async () => {
    const { user, location } = renderApp('/');
    await user.type(await searchbox(), 'Bài của người lạ');
    const links = await within(box()).findAllByRole('link', { name: /Bài của người lạ/ });
    await user.click(links.find((link) => link.getAttribute('href') === '/post/p3')!);
    await waitFor(() => expect(location()).toBe('/post/p3'));
    const card = (await screen.findByText('Bài của người lạ', { selector: 'p, div, span' })).closest('article')!;
    expect(within(card).getByText('Người Lạ')).toBeTruthy();
  });

  it('bài không tồn tại / không có quyền → màn hình lỗi', async () => {
    renderApp('/post/khong-co');
    expect(await screen.findByText('Không tìm thấy bài viết')).toBeTruthy();
  });
});
