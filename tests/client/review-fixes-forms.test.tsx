// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import React from 'react';
import { render } from '@testing-library/react';
import { installBrowserStubs, renderApp, feedLoaded, post, screen, waitFor, within, act, fireEvent } from './harness';
import { db, calls, apiModule, makeUser } from './fakeServer';
import { errorText } from '../../src/utils/errorText';
import { textMatches } from '../../src/utils/textMatch';
import { ConfirmDialogProvider, useConfirm } from '../../src/context/ConfirmDialogContext';
import type { GroupEvent, GroupMember, NotificationItem, PageReview, Post } from '../../src/types';

// Test cho đợt rà soát thứ hai: biểu mẫu không làm mất nội dung khi lỗi, báo lỗi đúng nguyên nhân,
// danh sách dài tải được hết, liên kết sao chép mở đúng bài... (đợt đầu: review-fixes.test.tsx).

const original = { ...apiModule.api };
beforeEach(() => installBrowserStubs());
afterEach(() => {
  Object.assign(apiModule.api, original);
});

const SERVER_ERROR = 'Lỗi máy chủ giả lập';
const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();
const lastBody = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path).at(-1)?.body as Record<string, unknown> | undefined;
const countCalls = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path).length;
const isDisabled = (element: HTMLElement) => (element as HTMLButtonElement).disabled;

const makePost = (id: string, authorId: string, content: string, minutes: number, extra: Partial<Post> = {}): Post => ({
  id,
  author: db.users.find((u) => u.id === authorId)!,
  content,
  privacy: 'public',
  createdAt: minutesAgo(minutes),
  reactions: [],
  commentsCount: 0,
  sharesCount: 0,
  ...extra,
});

type User = ReturnType<typeof renderApp>['user'];
/** Mở menu "..." của một bài rồi chọn một mục. */
const chooseInMenu = async (user: User, postId: string, item: string) => {
  await user.click(within(post(postId)).getByRole('button', { name: 'Tuỳ chọn bài viết' }));
  await user.click(within(post(postId)).getByText(item));
};
/** Request kế tiếp tới đường dẫn này bị rớt mạng (fetch ném TypeError, không phải lỗi do server trả). */
const loseNetworkOnce = (method: 'get' | 'post', path: string) => {
  apiModule.api[method] = ((p: string, body?: unknown) => {
    if (!p.startsWith(path)) return (original[method] as (p: string, b?: unknown) => Promise<unknown>)(p, body);
    apiModule.api[method] = original[method] as never;
    return Promise.reject(new TypeError('Failed to fetch'));
  }) as never;
};

describe('errorText / textMatches', () => {
  it('lỗi từ server → đúng câu của server; lỗi khác → câu dự phòng', () => {
    expect(errorText(new apiModule.ApiError(429, 'Bạn thao tác quá nhanh.'))).toBe('Bạn thao tác quá nhanh.');
    expect(errorText(new TypeError('Failed to fetch'))).toBe('Không kết nối được tới máy chủ. Vui lòng thử lại.');
    expect(errorText('lạ', 'Không lưu được.')).toBe('Không lưu được.');
  });

  it.each([
    ['Nguyễn Đức Ánh', 'nguyen', true],
    ['Nguyễn Đức Ánh', 'duc anh', true],
    ['Nguyễn Đức Ánh', 'ĐỨC', true],
    ['Nguyen Duc', 'nguyễn', true],
    ['Trần Bình', 'binhh', false],
    ['Trần Bình', '', true],
  ])('textMatches(%s, %s) = %s', (name, query, expected) => {
    expect(textMatches(name, query)).toBe(expected);
  });
});

describe('Đăng nhập / đăng ký báo đúng nguyên nhân lỗi', () => {
  const login = async (user: User) => {
    await user.type(screen.getByLabelText('Email'), 'u1@test.vn');
    await user.type(screen.getByLabelText('Mật khẩu'), 'secret123');
    await user.click(screen.getByRole('button', { name: /^Đăng nhập/ }));
  };

  it('server lỗi 500 → không đổ oan cho mật khẩu', async () => {
    const { user } = renderApp('/login', { loggedIn: false, seed: () => void db.failNext.add('POST /auth/login') });
    await login(user);
    const alert = await screen.findByRole('alert');
    expect(alert.textContent).toContain(SERVER_ERROR);
    expect(alert.textContent).not.toContain('mật khẩu không chính xác');
  });

  it('mất mạng → nói là không kết nối được; bấm lại thì vào', async () => {
    const { user, location } = renderApp('/login', { loggedIn: false });
    loseNetworkOnce('post', '/auth/login');
    await login(user);
    expect((await screen.findByRole('alert')).textContent).toContain('Không kết nối được tới máy chủ');
    await user.click(screen.getByRole('button', { name: /^Đăng nhập/ }));
    await waitFor(() => expect(location()).toBe('/'));
  });

  it('đăng ký: server lỗi → không nói nhầm "email đã tồn tại"; ô username có cùng luật với server', async () => {
    const { user } = renderApp('/register', { loggedIn: false, seed: () => void db.failNext.add('POST /auth/register') });
    const username = screen.getByLabelText('Tên người dùng (@username)') as HTMLInputElement;
    expect([username.minLength, username.maxLength]).toEqual([3, 30]);
    const allowed = new RegExp(`^(?:${username.pattern})$`);
    expect(['nguyen.van_a1', 'abc'].every((name) => allowed.test(name))).toBe(true);
    expect(['nguyễn', 'a-b', 'a b'].some((name) => allowed.test(name))).toBe(false);

    await user.type(screen.getByLabelText('Họ và tên'), 'A');
    await user.type(username, 'nguoimoi');
    await user.type(screen.getByLabelText('Email'), 'moi@test.vn');
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau1');
    await user.click(screen.getByRole('button', { name: /^Đăng ký tài khoản/ }));
    expect((await screen.findByRole('alert')).textContent).toContain(SERVER_ERROR);
  });
});

describe('Cài đặt: lỗi mạng không làm treo màn hình', () => {
  it('"Tôi đã xác minh" lỗi → có toast và hai nút dùng lại được', async () => {
    const { user } = renderApp('/', { seed: () => void (db.me.emailVerified = false) });
    await feedLoaded();
    db.failNext.add('GET /auth/me');
    const check = screen.getByRole('button', { name: 'Tôi đã xác minh' });
    await user.click(check);
    expect(await screen.findByText(SERVER_ERROR)).toBeTruthy();
    expect(isDisabled(check)).toBe(false);
    expect(isDisabled(screen.getByRole('button', { name: /Gửi lại email/ }))).toBe(false);
  });

  it('bỏ chặn lỗi → toast, người đó vẫn còn trong danh sách; bấm lại thì bỏ chặn được', async () => {
    const { user } = renderApp('/settings/blocked', { seed: () => void (db.blocked = ['s1']) });
    const unblock = async () => {
      await user.click(await screen.findByRole('button', { name: 'Bỏ chặn' }));
      await user.click(await screen.findByRole('button', { name: 'Đồng ý' }));
    };
    await screen.findByText('Người Lạ');
    db.failNext.add('DELETE /users/s1/block');
    await unblock();
    expect(await screen.findByText(SERVER_ERROR)).toBeTruthy();
    expect(screen.getByText('Người Lạ')).toBeTruthy();
    await unblock();
    expect(await screen.findByText('Đã bỏ chặn Người Lạ.')).toBeTruthy();
    expect(await screen.findByText('Bạn chưa chặn ai')).toBeTruthy();
  });

  it('tải gợi ý kết bạn lỗi → nút Thử lại thay vì nói "không còn gợi ý"', async () => {
    apiModule.api.get = ((path: string) => (path.startsWith('/friends/suggestions') ? Promise.reject(new TypeError('mất mạng')) : original.get(path))) as never;
    const { user } = renderApp('/friends');
    await user.click(await screen.findByRole('button', { name: /^Gợi ý/ }));
    expect(await screen.findByText('Không tải được gợi ý kết bạn')).toBeTruthy();
    expect(screen.queryByText('Không còn gợi ý mới')).toBeNull();
    apiModule.api.get = original.get; // có mạng trở lại
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Người Lạ')).toBeTruthy();
  });
});

describe('Thông báo: bộ lọc', () => {
  it('bộ lọc chưa có kết quả trong 30 thông báo đầu vẫn bấm "Xem thêm" được và tìm ra', async () => {
    const likes = Array.from({ length: 30 }, (_, i): NotificationItem => ({ ...db.notifications[0], id: `like${i}`, type: 'like', isRead: true }));
    const { user } = renderApp('/notifications', {
      seed: () => {
        const actor = db.users[1];
        const friend: NotificationItem = { id: 'fr1', userId: 'u1', actor, type: 'friend_accept', content: 'đã chấp nhận lời mời', targetId: actor.id, targetType: 'profile', isRead: true, createdAt: minutesAgo(99) };
        db.notifications = [...likes.map((n) => ({ ...n, userId: 'u1', actor, content: 'đã thả cảm xúc', targetId: 'p2', targetType: 'post' as const, createdAt: minutesAgo(5) })), friend];
      },
    });
    await screen.findAllByText(/đã thả cảm xúc/);
    await user.click(screen.getByRole('button', { name: 'Bạn bè' }));
    expect(screen.getByText('Không có thông báo phù hợp')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Xem thêm thông báo' }));
    expect(await screen.findByText(/đã chấp nhận lời mời/)).toBeTruthy();
    expect(screen.queryByText('Không có thông báo phù hợp')).toBeNull();
  });
});

describe('Hộp thoại đăng / sửa bài', () => {
  const dialog = () => screen.findByRole('dialog', { name: 'Đăng bài' });

  it('sửa bài: bỏ video và cảm xúc → gửi chuỗi rỗng để server gỡ hẳn', async () => {
    const { user } = renderApp('/', { seed: () => Object.assign(db.posts[1], { video: '/v.mp4', feeling: 'hào hứng 🌟', location: 'Huế' }) });
    await feedLoaded();
    await chooseInMenu(user, 'p2', 'Chỉnh sửa bài viết');
    const form = await dialog();
    await user.click(within(form).getByRole('button', { name: 'Bỏ video' }));
    await user.click(within(form).getByTitle('Cảm xúc'));
    await user.click(within(form).getByRole('button', { name: 'hào hứng 🌟' })); // bấm lại cảm xúc đang chọn = bỏ
    await user.click(within(form).getByTitle('Check-in'));
    await user.clear(within(form).getByLabelText('Vị trí'));
    await user.click(within(form).getByRole('button', { name: 'Lưu thay đổi' }));
    await screen.findByText('Đã cập nhật bài viết!');
    expect(lastBody('PATCH', '/posts/p2')).toMatchObject({ video: '', feeling: '', location: '', content: 'Bài của tôi' });
    expect(post('p2').querySelector('video')).toBeNull();
    expect(post('p2').textContent).not.toContain('hào hứng');
  });

  it('sửa bài lỗi → hộp thoại vẫn mở với chữ vừa sửa, nút bấm lại được', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await chooseInMenu(user, 'p2', 'Chỉnh sửa bài viết');
    const form = await dialog();
    await user.type(within(form).getByRole('textbox'), ' thêm chữ');
    db.failNext.add('PATCH /posts/p2');
    await user.click(within(form).getByRole('button', { name: 'Lưu thay đổi' }));
    await screen.findByText(SERVER_ERROR);
    expect((within(form).getByRole('textbox') as HTMLTextAreaElement).value).toBe('Bài của tôi thêm chữ');
    expect(isDisabled(within(form).getByRole('button', { name: 'Lưu thay đổi' }))).toBe(false);
  });

  it('bấm đúp nút đăng → chỉ gửi một bài', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await user.click(screen.getAllByRole('button', { name: 'Đăng bài' })[0]);
    const form = await dialog();
    await user.type(within(form).getByRole('textbox'), 'Chỉ một lần');
    act(() => {
      fireEvent.submit(form);
    });
    act(() => {
      fireEvent.submit(form);
    });
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Đăng bài' })).toBeNull());
    expect(countCalls('POST', '/posts')).toBe(1);
  });

  it('sửa bài của Trang: không có ô chọn quyền riêng tư (bài của Trang luôn công khai)', async () => {
    const { user } = renderApp('/pages/pg2', { seed: () => void db.posts.push(makePost('pp1', 'u1', 'Bài của tiệm', 3, { pageId: 'pg2', pageName: 'Tiệm Của Tôi' })) });
    await screen.findByText('Bài của tiệm');
    await chooseInMenu(user, 'pp1', 'Chỉnh sửa bài viết');
    const form = await dialog();
    expect(within(form).queryByLabelText('Quyền riêng tư')).toBeNull();
    expect(within(form).getByText(/đăng với tư cách trang/)).toBeTruthy();
  });

  it('sửa bài thăm dò không có chữ → nút lưu không bị khoá', async () => {
    const poll = { options: [{ text: 'Biển', votes: 0 }, { text: 'Núi', votes: 0 }], multiple: false, myVotes: [], totalVoters: 0 };
    const { user } = renderApp('/', { seed: () => Object.assign(db.posts[1], { content: '', poll }) });
    await feedLoaded();
    await chooseInMenu(user, 'p2', 'Chỉnh sửa bài viết');
    expect(isDisabled(within(await dialog()).getByRole('button', { name: 'Lưu thay đổi' }))).toBe(false);
  });

  it.each([
    ['nhóm', '/groups/g1', '/groups/g1/posts', 'Đăng vào nhóm'],
    ['Trang', '/pages/pg2', '/pages/pg2/posts', 'Đăng lên trang'],
  ])('đăng bài vào %s: nhãn chủ đề, cảm xúc và vị trí đều được gửi lên server', async (_where, path, apiPath, submitLabel) => {
    const { user } = renderApp(path);
    const openButton = await waitFor(() => {
      const button = document.querySelector<HTMLElement>('main .card button.rounded-full.bg-slate-100');
      expect(button).toBeTruthy();
      return button!;
    });
    await user.click(openButton);
    const form = await dialog();
    await user.type(within(form).getByRole('textbox'), 'Bài có đủ thông tin');
    await user.click(within(form).getByTitle('Cảm xúc'));
    await user.click(within(form).getByRole('button', { name: 'hạnh phúc 😊' }));
    await user.click(within(form).getByTitle('Check-in'));
    await user.type(within(form).getByLabelText('Vị trí'), 'Sa Pa');
    await user.click(within(form).getByTitle('Nhãn chủ đề'));
    await user.click(within(form).getByRole('button', { name: /Du lịch/ }));
    await user.click(within(form).getByRole('button', { name: submitLabel }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Đăng bài' })).toBeNull());
    expect(lastBody('POST', apiPath)).toMatchObject({ feeling: 'hạnh phúc 😊', location: 'Sa Pa', topics: ['du-lich'] });
  });
});

describe('Story, chia sẻ, gửi, báo cáo: lỗi thì giữ hộp thoại', () => {
  it('đăng story lỗi → giữ nội dung; đăng lại được', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await user.click(screen.getAllByText(/Tạo tin/)[0]);
    const dialog = await screen.findByRole('dialog', { name: 'Tạo tin mới' });
    await user.type(within(dialog).getByPlaceholderText('Gõ suy nghĩ của bạn...'), 'Story quan trọng');
    db.failNext.add('POST /stories');
    await user.click(within(dialog).getByRole('button', { name: 'Chia sẻ lên Tin' }));
    await screen.findByText(SERVER_ERROR);
    expect((within(dialog).getByPlaceholderText('Gõ suy nghĩ của bạn...') as HTMLTextAreaElement).value).toBe('Story quan trọng');
    await user.click(within(dialog).getByRole('button', { name: 'Chia sẻ lên Tin' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Tạo tin mới' })).toBeNull());
    expect(db.stories.some((s) => s.textContent === 'Story quan trọng')).toBe(true);
  });

  it('chia sẻ lỗi → giữ lời bình; bài của Trang hiện tên Trang trong khung xem trước', async () => {
    const { user } = renderApp('/pages/pg1', { seed: () => void db.posts.push(makePost('pp1', 'f1', 'Tin của trang', 3, { pageId: 'pg1', pageName: 'Trang Công Nghệ' })) });
    await screen.findByText('Tin của trang');
    await user.click(within(post('pp1')).getByRole('button', { name: /Chia sẻ/ }));
    await user.click(within(post('pp1')).getByText('Chia sẻ lên trang cá nhân'));
    const dialog = await screen.findByRole('dialog', { name: 'Chia sẻ bài viết' });
    expect(within(dialog).getByText('Trang Công Nghệ')).toBeTruthy();
    expect(within(dialog).queryByText('Bạn Một')).toBeNull();
    await user.type(within(dialog).getByRole('textbox'), 'Đáng đọc');
    db.failNext.add('POST /posts/pp1/share');
    await user.click(within(dialog).getByRole('button', { name: 'Chia sẻ ngay' }));
    await screen.findByText(SERVER_ERROR);
    expect((within(dialog).getByRole('textbox') as HTMLTextAreaElement).value).toBe('Đáng đọc');
    await user.click(within(dialog).getByRole('button', { name: 'Chia sẻ ngay' }));
    await waitFor(() => expect(screen.queryByRole('dialog', { name: 'Chia sẻ bài viết' })).toBeNull());
    expect(lastBody('POST', '/posts/pp1/share')).toEqual({ message: 'Đáng đọc' });
  });

  it('gửi bài qua tin nhắn lỗi → hộp thoại chọn bạn vẫn mở, không bật cửa sổ chat trống', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await user.click(within(post('p1')).getByRole('button', { name: /Chia sẻ/ }));
    await user.click(within(post('p1')).getByText('Gửi qua tin nhắn'));
    const dialog = await screen.findByRole('dialog', { name: 'Gửi bài viết cho bạn bè' });
    db.failNext.add('POST /messages/conversations/cv1/share-post');
    await user.click(within(dialog).getByRole('button', { name: /Bạn Một/ }));
    await screen.findByText(SERVER_ERROR);
    expect(screen.getByRole('dialog', { name: 'Gửi bài viết cho bạn bè' })).toBeTruthy();
  });

  it('báo cáo bài trong nhóm lỗi → giữ lý do vừa viết', async () => {
    const { user } = renderApp('/groups/g3', { seed: () => void db.posts.push(makePost('gp1', 'f1', 'Bài trong nhóm', 3, { groupId: 'g3', groupName: 'Nhóm Của Bạn Một', groupStatus: 'approved', privacy: 'only_me' })) });
    await screen.findByText('Bài trong nhóm');
    await chooseInMenu(user, 'gp1', 'Báo cáo bài viết');
    const dialog = await screen.findByRole('dialog', { name: 'Báo cáo bài viết' });
    await user.type(within(dialog).getByLabelText('Lý do báo cáo'), 'Quảng cáo');
    db.failNext.add('POST /groups/g3/posts/gp1/report');
    await user.click(within(dialog).getByRole('button', { name: 'Gửi báo cáo' }));
    await screen.findByText(SERVER_ERROR);
    expect((within(dialog).getByLabelText('Lý do báo cáo') as HTMLTextAreaElement).value).toBe('Quảng cáo');
  });
});

describe('Ẩn bài, xoá reel, sao chép liên kết', () => {
  it('Hoàn tác ở tab "Dành cho bạn" đưa bài về đúng vị trí cũ', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await user.click(screen.getByRole('button', { name: /Dành cho bạn/ }));
    await waitFor(() => expect(post('p3')).toBeTruthy());
    const order = () => [...document.querySelectorAll('article')].map((a) => a.id);
    const before = order();
    await chooseInMenu(user, 'p3', 'Ẩn bài viết');
    await waitFor(() => expect(post('p3')).toBeNull());
    await user.click(await screen.findByRole('button', { name: 'Hoàn tác' }));
    await waitFor(() => expect(order()).toEqual(before));
  });

  it('xoá reel lỗi → reel vẫn còn trên màn hình', async () => {
    const { user } = renderApp('/reels', { seed: () => void (db.posts.find((p) => p.id === 'rl1')!.author = db.users[0]) });
    await waitFor(() => expect(document.getElementById('reel-rl1')).toBeTruthy());
    db.failNext.add('DELETE /posts/rl1');
    await user.click(screen.getByRole('button', { name: 'Xoá reel' }));
    await user.click(await screen.findByRole('button', { name: 'Đồng ý' }));
    await screen.findByText(SERVER_ERROR);
    expect(document.getElementById('reel-rl1')).toBeTruthy();
  });

  it('sao chép liên kết bài trong nhóm → liên kết mở đúng bài đó, không phải trang nhóm', async () => {
    const { user } = renderApp('/groups/g1', { seed: () => void db.posts.push(makePost('gp1', 'f1', 'Bài trong nhóm', 3, { groupId: 'g1', groupName: 'Nhóm Công Khai', groupStatus: 'approved', privacy: 'only_me' })) });
    await screen.findByText('Bài trong nhóm');
    const writeText = vi.spyOn(navigator.clipboard, 'writeText');
    await chooseInMenu(user, 'gp1', 'Sao chép liên kết');
    await screen.findByText('Đã sao chép liên kết bài viết!');
    expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/post/gp1`);
  });

  it('trang chạy http (trình duyệt không có navigator.clipboard) → báo không sao chép được, không báo thành công giả', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    Object.defineProperty(navigator, 'clipboard', { value: undefined, configurable: true });
    await chooseInMenu(user, 'p1', 'Sao chép liên kết');
    expect(await screen.findByText('Không sao chép được liên kết.')).toBeTruthy();
    expect(screen.queryByText('Đã sao chép liên kết bài viết!')).toBeNull();
  });
});

describe('Danh sách dài: tải được hết', () => {
  const crowd = (count: number, status: GroupMember['status'] = 'active') =>
    Array.from({ length: count }, (_, i): GroupMember => ({ user: makeUser(`tv${i}`, `Thành Viên ${i}`), role: 'member', status, joinedAt: minutesAgo(1000 + i) }));
  const openMembers = async (user: User) => {
    await user.click(await screen.findByRole('button', { name: 'Thành viên' }));
    return screen.findByRole('list', { name: 'Danh sách thành viên' });
  };
  const rows = () => within(screen.getByRole('list', { name: 'Danh sách thành viên' })).getAllByRole('listitem');
  const more = (name: string) => screen.findByRole('button', { name });

  it('nhóm 133 người: "Xem thêm thành viên" tới hết; đuổi người ở trang cuối thì danh sách không bị thu lại', async () => {
    const { user } = renderApp('/groups/g1', { seed: () => void db.members.g1.push(...crowd(130)) });
    await openMembers(user);
    expect(rows()).toHaveLength(50);
    await user.click(await more('Xem thêm thành viên'));
    await waitFor(() => expect(rows()).toHaveLength(100));
    await user.click(await more('Xem thêm thành viên'));
    await waitFor(() => expect(rows()).toHaveLength(133));
    expect(screen.queryByRole('button', { name: 'Xem thêm thành viên' })).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Quản lý Thành Viên 129' }));
    await user.click(screen.getByText('Xoá khỏi nhóm'));
    await user.click(await screen.findByRole('button', { name: 'Đồng ý' }));
    await waitFor(() => expect(rows()).toHaveLength(132));
    expect(screen.queryByText('Thành Viên 129')).toBeNull();
  });

  it('tải thêm lỗi → toast, danh sách cũ còn nguyên và nút dùng lại được', async () => {
    const { user } = renderApp('/groups/g1', { seed: () => void db.members.g1.push(...crowd(60)) });
    await openMembers(user);
    db.failNext.add('GET /groups/g1/members');
    await user.click(await more('Xem thêm thành viên'));
    expect(await screen.findByText('Không tải được danh sách. Bạn thử lại nhé.')).toBeTruthy();
    expect(rows()).toHaveLength(50);
    await user.click(await more('Xem thêm thành viên'));
    await waitFor(() => expect(rows()).toHaveLength(63));
  });

  it('tải thành viên lỗi ngay từ đầu → màn hình lỗi, Thử lại thì hiện', async () => {
    const { user } = renderApp('/groups/g1', { seed: () => void db.failNext.add('GET /groups/g1/members') });
    await user.click(await screen.findByRole('button', { name: 'Thành viên' }));
    expect(await screen.findByText('Không tải được danh sách thành viên')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByRole('list', { name: 'Danh sách thành viên' })).toBeTruthy();
  });

  it.each(['trả về dữ liệu cũ', 'bị lỗi'])('lần tải cũ về muộn và %s → danh sách mới không bị ghi đè, không báo lỗi oan', async (outcome) => {
    const { user } = renderApp('/groups/g1', { seed: () => void db.members.g1.push(...crowd(60)) });
    await openMembers(user);
    // Lần "Xem thêm" bị treo; trong lúc chờ, đuổi một người làm danh sách tải lại
    let finishOld: () => void = () => {};
    apiModule.api.get = ((path: string) => {
      if (!path.startsWith('/groups/g1/members')) return original.get(path);
      apiModule.api.get = original.get;
      return new Promise((resolve, reject) => {
        finishOld = () => (outcome === 'bị lỗi' ? reject(new Error('muộn')) : resolve({ members: [], hasMore: false }));
      });
    }) as never;
    await user.click(await more('Xem thêm thành viên'));
    await user.click(screen.getByRole('button', { name: 'Quản lý Thành Viên 0' }));
    await user.click(screen.getByText('Xoá khỏi nhóm'));
    await user.click(await screen.findByRole('button', { name: 'Đồng ý' }));
    await waitFor(() => expect(screen.queryByText('Thành Viên 0')).toBeNull());
    await act(async () => finishOld());
    expect(rows()).toHaveLength(50);
    expect(screen.queryByText('Không tải được danh sách. Bạn thử lại nhé.')).toBeNull();
  });

  it('70 yêu cầu tham gia: hiện đúng tổng số và tải được trang sau', async () => {
    const { user } = renderApp('/groups/g1', { seed: () => void db.members.g1.push(...crowd(70, 'pending')) });
    await user.click(await screen.findByRole('button', { name: /^Quản trị/ }));
    const section = (await screen.findByText('Yêu cầu tham gia')).closest('section')!;
    await waitFor(() => expect(within(section).getAllByRole('button', { name: 'Chấp nhận' })).toHaveLength(50));
    expect(section.textContent).toContain('70');
    await user.click(within(section).getByRole('button', { name: 'Xem thêm yêu cầu' }));
    await waitFor(() => expect(within(section).getAllByRole('button', { name: 'Chấp nhận' })).toHaveLength(70));
  });

  it('người theo dõi Trang: tải trang sau; lỗi thì báo lỗi thay vì "chưa có ai theo dõi"', async () => {
    const seed = () => {
      db.pageFollowers = Array.from({ length: 60 }, (_, i) => makeUser(`td${i}`, `Người Theo ${i}`));
      db.failNext.add('GET /pages/pg2/followers');
    };
    const { user } = renderApp('/pages/pg2', { seed });
    await user.click(await screen.findByRole('button', { name: /^Quản trị/ }));
    const section = (await screen.findByText(/^Người theo dõi \(/)).closest('section')!;
    expect(await within(section).findByText('Không tải được người theo dõi')).toBeTruthy();
    expect(within(section).queryByText('Chưa có ai theo dõi trang này.')).toBeNull();
    await user.click(within(section).getByRole('button', { name: 'Thử lại' }));
    await user.click(await within(section).findByRole('button', { name: 'Xem thêm người theo dõi' }));
    expect(await within(section).findByText('Người Theo 59')).toBeTruthy();
  });
});

describe('Nhóm và Trang: quản trị', () => {
  it('cài đặt nhóm nói đúng luật: nhóm công khai cũng phải duyệt người mới', async () => {
    const { user } = renderApp('/groups/g1');
    await user.click(await screen.findByRole('button', { name: /^Quản trị/ }));
    expect(await screen.findByRole('option', { name: 'Công khai — ai cũng xem được bài viết' })).toBeTruthy();
    expect(screen.getByText('Câu hỏi khi xin vào nhóm (tối đa 3)')).toBeTruthy();
    expect(screen.queryByText(/vào được/)).toBeNull();
  });

  it('báo cáo trong nhóm: tải lỗi → Thử lại; hiện ảnh của bài bị báo cáo', async () => {
    const seed = () => {
      db.posts.push(makePost('gp1', 'f1', '', 3, { groupId: 'g1', groupName: 'Nhóm Công Khai', groupStatus: 'approved', privacy: 'only_me', images: ['/xau.png'] }));
      db.reports.push({ id: 'rp1', groupId: 'g1', postId: 'gp1', reporterId: 'f2', reason: 'Ảnh phản cảm' });
      db.failNext.add('GET /groups/g1/reports');
    };
    const { user } = renderApp('/groups/g1', { seed });
    await user.click(await screen.findByRole('button', { name: /^Quản trị/ }));
    expect(await screen.findByText('Không tải được báo cáo')).toBeTruthy();
    expect(screen.queryByText('Không có báo cáo nào cần xử lý.')).toBeNull();
    const section = screen.getByText('Báo cáo từ thành viên').closest('section')!;
    await user.click(within(section).getByRole('button', { name: 'Thử lại' }));
    expect((await within(section).findByRole('link', { name: 'Mở ảnh 1' })).getAttribute('href')).toBe('/xau.png');
  });

  it('Trang: chọn nút kêu gọi hành động thì ô liên kết là bắt buộc (trước đây bị bỏ qua âm thầm)', async () => {
    const { user } = renderApp('/pages/pg2');
    await user.click(await screen.findByRole('button', { name: /^Quản trị/ }));
    const link = (await screen.findByLabelText('Liên kết của nút')) as HTMLInputElement;
    expect([link.required, link.disabled]).toEqual([false, true]);
    const select = screen.getByLabelText('Nút kêu gọi hành động') as HTMLSelectElement;
    await user.selectOptions(select, select.options[1].value);
    expect([link.required, link.disabled]).toEqual([true, false]);
    await user.type(link, 'https://shop.example');
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await screen.findByText('Đã lưu thông tin trang.');
    expect(lastBody('PATCH', '/pages/pg2')).toMatchObject({ cta: { label: select.value, url: 'https://shop.example' } });
  });

  it('sự kiện: bấm nhanh sang "Đã qua" thì kết quả về muộn của "Sắp diễn ra" không ghi đè', async () => {
    const event = (id: string, title: string, ended: boolean): GroupEvent => ({ id, groupId: 'g1', title, description: '', location: '', startsAt: minutesAgo(ended ? 999 : -999), creator: db.me, goingCount: 0, interestedCount: 0, myStatus: null, ended });
    const { user } = renderApp('/groups/g1', { seed: () => void (db.events.g1 = [event('e1', 'Sắp tới', false), event('e2', 'Hôm trước', true)]) });
    const pending: { path: string; finish: () => void; fail: () => void }[] = [];
    apiModule.api.get = ((path: string) => {
      if (!path.startsWith('/groups/g1/events') || path.includes('past')) return original.get(path);
      return new Promise((resolve, reject) => pending.push({ path, finish: () => resolve(original.get(path)), fail: () => reject(new Error('muộn')) }));
    }) as never;
    await user.click(await screen.findByRole('button', { name: 'Sự kiện' }));
    await user.click(await screen.findByRole('button', { name: 'Đã qua' }));
    expect(await screen.findByText('Hôm trước')).toBeTruthy();
    await act(async () => pending[0].finish());
    expect(screen.queryByText('Sắp tới')).toBeNull();

    // Quay lại "Sắp diễn ra" rồi lại sang "Đã qua": lần này kết quả cũ bị lỗi cũng không được hiện lỗi
    await user.click(screen.getByRole('button', { name: 'Sắp diễn ra' }));
    await user.click(screen.getByRole('button', { name: 'Đã qua' }));
    expect(await screen.findByText('Hôm trước')).toBeTruthy();
    await act(async () => pending.at(-1)!.fail());
    expect(screen.queryByText('Không tải được sự kiện.')).toBeNull();
    expect(screen.getByText('Hôm trước')).toBeTruthy();
  });

  it('đánh giá Trang: tải thêm lỗi → toast, bấm lại thì tải được', async () => {
    const review = (i: number): PageReview => ({ id: `rv${i}`, user: db.users[1], rating: 5, text: `Đánh giá ${i}`, createdAt: minutesAgo(i), updatedAt: minutesAgo(i), mine: false });
    const { user } = renderApp('/pages/pg1', { seed: () => void (db.reviews.pg1 = Array.from({ length: 12 }, (_, i) => review(i))) });
    await user.click(await screen.findByRole('button', { name: /^Đánh giá/ }));
    const more = await screen.findByRole('button', { name: 'Xem thêm đánh giá' });
    db.failNext.add('GET /pages/pg1/reviews');
    await user.click(more);
    expect(await screen.findByText('Không tải thêm được đánh giá. Bạn thử lại nhé.')).toBeTruthy();
    await user.click(more);
    expect(await screen.findByText('Đánh giá 11')).toBeTruthy();
  });
});

describe('Nội dung dài, gắn thẻ, tìm không dấu', () => {
  it('bài dài cắt ở khoảng trắng: không cắt đôi #hashtag; chuỗi liền quá dài thì không cắt đôi biểu tượng cảm xúc', async () => {
    const longTag = `${'chữ '.repeat(98)}#dulichvietnam cuối bài`; // ký tự thứ 400 rơi vào giữa hashtag
    const emojis = '😀'.repeat(450);
    renderApp('/', { seed: () => db.posts.push(makePost('dai1', 'u1', longTag, 1), makePost('dai2', 'u1', emojis, 2)) });
    await feedLoaded();
    const first = post('dai1').querySelector('p')!;
    expect(first.textContent!.endsWith('chữ…')).toBe(true);
    expect(within(post('dai1')).queryByRole('link', { name: /#dulich/ })).toBeNull();
    expect(post('dai2').querySelector('p')!.textContent).toBe(`${'😀'.repeat(400)}…`);
  });

  it('gõ "@ban mot" không dấu vẫn gợi ý "Bạn Một"; gợi ý là nút bấm được bằng bàn phím', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await user.click(screen.getAllByRole('button', { name: 'Đăng bài' })[0]);
    const form = await screen.findByRole('dialog', { name: 'Đăng bài' });
    const box = within(form).getByRole('textbox') as HTMLTextAreaElement;
    await user.type(box, '@mot');
    const suggestion = await within(form).findByRole('button', { name: 'Bạn Một' });
    suggestion.focus();
    await user.keyboard('{Enter}');
    expect(box.value).toContain('@Bạn Một');
  });

  it('chọn bạn để gắn thẻ bằng bàn phím, có trạng thái đã chọn cho trình đọc màn hình', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await user.click(screen.getAllByRole('button', { name: 'Đăng bài' })[0]);
    const form = await screen.findByRole('dialog', { name: 'Đăng bài' });
    await user.click(within(form).getByTitle('Gắn thẻ bạn bè'));
    const friend = within(form).getByRole('button', { name: 'Bạn Hai' });
    expect(friend.getAttribute('aria-pressed')).toBe('false');
    friend.focus();
    await user.keyboard(' ');
    expect(friend.getAttribute('aria-pressed')).toBe('true');
    expect(form.textContent).toContain('cùng với Bạn Hai');
  });

  it('trang Bạn bè: gõ "mot" ra "Bạn Một"', async () => {
    const { user } = renderApp('/friends');
    await screen.findByText('Bạn Hai');
    const main = within(screen.getByRole('main'));
    await user.type(main.getByPlaceholderText(/^Tìm/), 'mot');
    expect(main.getByText('Bạn Một')).toBeTruthy();
    expect(main.queryByText('Bạn Hai')).toBeNull();
  });
});

describe('Hộp thoại xác nhận', () => {
  it('Esc chỉ đóng hộp xác nhận, hộp thoại nằm bên dưới vẫn mở', async () => {
    const onEscapeBelow = vi.fn();
    const Below: React.FC = () => {
      const confirm = useConfirm();
      React.useEffect(() => {
        const listen = (e: KeyboardEvent) => e.key === 'Escape' && onEscapeBelow();
        document.addEventListener('keydown', listen);
        return () => document.removeEventListener('keydown', listen);
      }, []);
      return <button onClick={() => void confirm('Xoá nhé?').then((ok) => answers.push(ok))}>Hỏi</button>;
    };
    const answers: boolean[] = [];
    render(
      <ConfirmDialogProvider>
        <Below />
      </ConfirmDialogProvider>
    );
    fireEvent.click(screen.getByText('Hỏi'));
    expect(await screen.findByText('Xoá nhé?')).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'a' }); // phím khác không ảnh hưởng
    expect(screen.getByText('Xoá nhé?')).toBeTruthy();
    fireEvent.keyDown(document.body, { key: 'Escape' });
    await waitFor(() => expect(answers).toEqual([false]));
    expect(screen.queryByText('Xoá nhé?')).toBeNull();
    expect(onEscapeBelow).not.toHaveBeenCalled();
    fireEvent.keyDown(document.body, { key: 'Escape' }); // hết hộp xác nhận thì Esc hoạt động bình thường
    expect(onEscapeBelow).toHaveBeenCalledTimes(1);
  });

  it('hỏi câu thứ hai khi câu đầu chưa trả lời → câu đầu coi như Huỷ, không bị treo', async () => {
    const answers: string[] = [];
    const AskTwice: React.FC = () => {
      const confirm = useConfirm();
      const ask = (name: string) => void confirm(name).then((ok) => answers.push(`${name}:${ok}`));
      return (
        <>
          <button onClick={() => ask('một')}>Hỏi một</button>
          <button onClick={() => ask('hai')}>Hỏi hai</button>
        </>
      );
    };
    render(
      <ConfirmDialogProvider>
        <AskTwice />
      </ConfirmDialogProvider>
    );
    fireEvent.click(screen.getByText('Hỏi một'));
    fireEvent.click(screen.getByText('Hỏi hai'));
    await waitFor(() => expect(answers).toEqual(['một:false']));
    fireEvent.click(screen.getByRole('button', { name: 'Đồng ý' }));
    await waitFor(() => expect(answers).toEqual(['một:false', 'hai:true']));
  });
});
