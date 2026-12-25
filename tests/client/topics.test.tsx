// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, post, screen, waitFor, within } from './harness';
import { db, calls } from './fakeServer';
import { TOPICS, topicLabel, topicById } from '../../src/utils/topics';

// Nhãn chủ đề của bài, câu hỏi làm quen lúc đăng ký, sở thích trong hồ sơ, bảng tin "Dành cho bạn" và lý do gợi ý kết bạn.

beforeEach(() => installBrowserStubs());

type User = ReturnType<typeof renderApp>['user'];
const chip = (name: string) => screen.getByRole('button', { name: new RegExp(name) });

describe('Trang "Làm quen với bạn" (/welcome) sau khi đăng ký', () => {
  // Tài khoản mới: chưa có sở thích, mục đích, nơi sống
  const open = async () => {
    const app = renderApp('/welcome', { seed: () => void (db.me = { ...db.me, interests: [], purposes: [], location: undefined }) });
    await screen.findByRole('heading', { name: 'Làm quen với bạn' }); // chờ kiểm tra đăng nhập xong
    return app;
  };
  const submit = (user: User) => user.click(screen.getByRole('button', { name: /^Lưu và bắt đầu/ }));

  it('hiện đủ chủ đề và mục đích để chọn; mặc định chưa chọn gì', async () => {
    await open();
    expect(document.body.textContent).toContain(`Chào mừng ${db.me.name} đến với SocialNet!`);
    const topics = screen.getByRole('group', { name: 'Chủ đề quan tâm' });
    expect(within(topics).getAllByRole('button')).toHaveLength(TOPICS.length);
    expect(within(topics).getAllByRole('button').every((b) => b.getAttribute('aria-pressed') === 'false')).toBe(true);
    expect(within(screen.getByRole('group', { name: 'Mục đích sử dụng' })).getAllByRole('button')).toHaveLength(6);
  });

  it('chọn chủ đề, mục đích, nhập nơi sống → gửi lên server; bấm lại để bỏ chọn', async () => {
    const { user } = await open();
    await user.click(chip('Làm đẹp'));
    await user.click(chip('Du lịch'));
    await user.click(chip('Game'));
    await user.click(chip('Game')); // bỏ chọn
    await user.click(screen.getByRole('button', { name: 'Kết bạn mới' }));
    await user.click(screen.getByRole('button', { name: 'Học hỏi kiến thức' }));
    await user.click(screen.getByRole('button', { name: 'Học hỏi kiến thức' })); // bỏ chọn
    await user.type(screen.getByLabelText('Bạn đang sống ở đâu?'), '  Đà Nẵng ');
    await submit(user);
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH' && c.path === '/users/me')?.body).toEqual({ interests: ['lam-dep', 'du-lich'], purposes: ['make-friends'], location: 'Đà Nẵng' }));
  });

  it('lưu xong → vào bảng tin (xếp theo sở thích vừa chọn); sở thích đã lưu vào tài khoản', async () => {
    const { user, location } = await open();
    await user.click(chip('Du lịch'));
    await submit(user);
    await waitFor(() => expect(location()).toBe('/'));
    expect(db.me.interests).toEqual(['du-lich']);
    await feedLoaded();
    expect(calls.some((c) => c.path.startsWith('/posts/recommended'))).toBe(true);
  });

  it('"Bỏ qua" → vào bảng tin, không gửi gì lên server', async () => {
    const { user, location } = await open();
    await user.click(screen.getByRole('button', { name: 'Bỏ qua' }));
    await waitFor(() => expect(location()).toBe('/'));
    expect(calls.some((c) => c.path === '/users/me')).toBe(false);
    expect(await feedLoaded()).toBeTruthy();
  });

  it('lưu lỗi → báo lỗi, ở lại trang, bấm lại thì lưu được', async () => {
    const { user, location } = await open();
    db.failNext.add('PATCH /users/me');
    await submit(user);
    expect((await screen.findByRole('alert')).textContent).toBeTruthy();
    expect(location()).toBe('/welcome');
    await submit(user);
    await waitFor(() => expect(location()).toBe('/'));
  });

  it('chưa đăng nhập mà mở /welcome → về trang đăng nhập', async () => {
    const { location } = renderApp('/welcome', { loggedIn: false });
    await waitFor(() => expect(location()).toBe('/login'));
  });

  it('tối đa 8 chủ đề: chọn đủ thì các chủ đề còn lại bị khoá; bỏ một cái thì mở lại', async () => {
    const { user } = await open();
    for (const t of TOPICS.slice(0, 8)) await user.click(chip(t.label));
    expect((chip(TOPICS[8].label) as HTMLButtonElement).disabled).toBe(true);
    await user.click(chip(TOPICS[0].label));
    expect((chip(TOPICS[8].label) as HTMLButtonElement).disabled).toBe(false);
  });
});

describe('Sở thích trong hồ sơ', () => {
  it('hiện các chủ đề đã chọn, đổi rồi lưu → gửi interests', async () => {
    const { user } = renderApp('/settings/profile', { seed: () => void (db.me.interests = ['sach']) });
    const group = await screen.findByRole('group', { name: 'Chủ đề quan tâm' });
    expect(within(group).getByRole('button', { name: /Sách/ }).getAttribute('aria-pressed')).toBe('true');
    await user.click(within(group).getByRole('button', { name: /Âm nhạc/ }));
    await user.click(within(group).getByRole('button', { name: /Sách/ }));
    await user.click(screen.getByRole('button', { name: /Lưu thay đổi/ }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH' && c.path === '/users/me')?.body).toMatchObject({ interests: ['am-nhac'] }));
  });
});

describe('Nhãn chủ đề của bài', () => {
  it('thẻ bài hiện nhãn có biểu tượng, bấm vào mở tìm kiếm theo chủ đề; bài không nhãn thì không có', async () => {
    const { user, location } = renderApp('/');
    await feedLoaded();
    const labels = within(post('p3')).getByLabelText('Nhãn chủ đề');
    expect(within(labels).getAllByRole('link').map((l) => l.textContent)).toEqual(['💄 Làm đẹp', '🐶 Thú cưng']);
    expect(within(post('p2')).queryByLabelText('Nhãn chủ đề')).toBeNull();
    await user.click(within(labels).getByRole('link', { name: /Làm đẹp/ }));
    await waitFor(() => expect(location()).toBe(`/search?q=${encodeURIComponent('Làm đẹp')}`));
  });

  it('đăng bài: chọn tối đa 3 nhãn → gửi topics; không chọn thì gửi rỗng (server tự gán)', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    const open = async () => {
      await user.click(screen.getByText('Trần Xuân Hoàng ơi, bạn đang nghĩ gì thế?'));
      return screen.getByRole('dialog', { name: 'Đăng bài' });
    };
    let dialog = await open();
    await user.type(within(dialog).getByRole('textbox'), 'Bài chưa chọn nhãn');
    await user.click(within(dialog).getByRole('button', { name: 'Đăng bài viết' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST' && c.path === '/posts').at(-1)?.body).toMatchObject({ topics: [] }));

    dialog = await open();
    await user.type(within(dialog).getByRole('textbox'), 'Bài có nhãn');
    await user.click(within(dialog).getByRole('button', { name: 'Nhãn chủ đề' }));
    const picker = within(dialog).getByRole('group', { name: 'Nhãn chủ đề' });
    for (const label of ['Sách', 'Game', 'Du lịch']) await user.click(within(picker).getByRole('button', { name: new RegExp(label) }));
    expect((within(picker).getByRole('button', { name: /Âm nhạc/ }) as HTMLButtonElement).disabled).toBe(true); // đã đủ 3
    await user.click(within(dialog).getByRole('button', { name: 'Đăng bài viết' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST' && c.path === '/posts').at(-1)?.body).toMatchObject({ topics: ['sach', 'game', 'du-lich'] }));
  });

  it('tiện ích: topicLabel / topicById', () => {
    expect(topicLabel('lam-dep')).toBe('Làm đẹp');
    expect(topicLabel('khong-co')).toBe('khong-co');
    expect(topicById('khong-co')).toBeUndefined();
  });
});

describe('Bảng tin trang chủ (một danh sách trộn chung)', () => {
  const openForYou = async (seed?: () => void) => {
    const ctx = renderApp('/', { seed });
    await feedLoaded();
    return ctx;
  };

  it('bài trùng sở thích lên đầu; lý do nằm trong menu "..." → "Vì sao tôi thấy bài này?" (không còn dòng nhãn phía trên thẻ)', async () => {
    const { user } = await openForYou(() => void (db.me.interests = ['lam-dep']));
    await waitFor(() => expect((document.querySelector('article') as HTMLElement).id).toBe('post-p3'));
    expect(screen.queryByText(/Vì bạn quan tâm/)).toBeNull();
    await user.click(within(post('p3')).getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    await user.click(screen.getByText('Vì sao tôi thấy bài này?'));
    const dialog = screen.getByRole('dialog', { name: 'Vì sao tôi thấy bài này?' });
    expect(within(within(dialog).getByRole('list', { name: 'Lý do bài hiện ở đây' })).getByText('Bạn quan tâm Làm đẹp')).toBeTruthy();
  });

  it('nhãn nhỏ cạnh thời gian theo nguồn bài: người lạ → "Gợi ý cho bạn", người đang theo dõi → "Đang theo dõi", bạn bè thì không có', async () => {
    await openForYou(() => void db.following.push('s1'));
    await waitFor(() => expect(within(post('p3')).getByText('· Đang theo dõi')).toBeTruthy());
    expect(within(post('p1')).queryByText(/Gợi ý cho bạn|Đang theo dõi/)).toBeNull();
  });

  it('bài người lạ không theo dõi có nhãn "Gợi ý cho bạn"; trang cá nhân (không phải bảng tin) thì không có nhãn và không có mục "Vì sao"', async () => {
    const { user } = await openForYou();
    expect(within(post('p3')).getByText('· Gợi ý cho bạn')).toBeTruthy();
    await user.click(screen.getAllByRole('link', { name: /Trang cá nhân/ })[0]);
    await waitFor(() => expect(post('p2')).toBeTruthy());
    expect(within(post('p2')).queryByText(/Gợi ý cho bạn/)).toBeNull();
    await user.click(within(post('p2')).getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    expect(screen.queryByText('Vì sao tôi thấy bài này?')).toBeNull();
  });

  it('chưa có sở thích → vẫn có bài, không có dòng gợi ý; hết bài thì báo đã xem hết', async () => {
    await openForYou();
    expect(await screen.findByText('Bạn đã xem hết bài viết.')).toBeTruthy();
    expect(screen.queryByText(/Vì bạn quan tâm/)).toBeNull();
    expect(document.querySelectorAll('article').length).toBeGreaterThan(0);
  });

  it('nhiều bài → "Xem thêm bài viết" nối thêm trang kế, không trùng bài', async () => {
    const { user } = await openForYou(() => {
      const friendPost = db.posts.find((p) => p.author.id !== db.me.id)!;
      for (let i = 0; i < 25; i++) db.posts.push({ ...friendPost, id: `x${i}`, content: `Bài thêm ${i}`, createdAt: new Date(Date.now() - (300 + i) * 60_000).toISOString() }); // cũ hơn các bài mẫu
    });
    const more = await screen.findByRole('button', { name: 'Xem thêm bài viết' });
    expect(document.querySelectorAll('article').length).toBe(20);
    await user.click(more);
    const total = db.posts.filter((p) => !p.groupId && !p.kind).length; // có cả bài của chính mình
    await waitFor(() => expect(document.querySelectorAll('article').length).toBe(total));
    expect(new Set([...document.querySelectorAll('article')].map((a) => a.id)).size).toBe(total);
    expect(screen.getByText('Bạn đã xem hết bài viết.')).toBeTruthy();
  });

  it('không có bài nào → màn hình trống', async () => {
    renderApp('/', { seed: () => void (db.posts = []) });
    expect(await screen.findByText('Chưa có bài viết nào')).toBeTruthy();
  });

  it('tải lỗi → màn hình lỗi, "Thử lại" tải lại được', async () => {
    const { user } = renderApp('/', { seed: () => void db.failNext.add('GET /posts/recommended') });
    await user.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Bạn đã xem hết bài viết.')).toBeTruthy();
  });

  it('thả cảm xúc ở bài gợi ý → gọi server và hiện ngay trên thẻ', async () => {
    const { user } = await openForYou();
    const card = (await screen.findByText('Bài của người lạ')).closest('article') as HTMLElement;
    await user.click(within(card).getByRole('button', { name: /^Thích/ }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/posts/p3/react')).toBe(true));
  });
});

describe('Lý do gợi ý kết bạn', () => {
  it('tab Gợi ý hiện "bạn chung / cùng quan tâm" thay cho nơi làm việc', async () => {
    const { user } = renderApp('/friends');
    await user.click(await screen.findByRole('button', { name: /Gợi ý/ }));
    expect(await screen.findByText('2 bạn chung · Cùng quan tâm: Làm đẹp')).toBeTruthy();
  });
});
