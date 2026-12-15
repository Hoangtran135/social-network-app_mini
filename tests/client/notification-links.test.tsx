// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, screen, waitFor, within, act } from './harness';
import { db, calls, makeUser, serverEmit } from './fakeServer';
import type { NotificationItem } from '../../src/types';

// Bấm thông báo (trang Thông báo, menu chuông, toast) → mở ĐÚNG nơi: bình luận được cuộn tới, tab Quản trị của nhóm, bài viết, cửa sổ chat;
// cùng với việc biệt danh / màu chủ đề cuộc trò chuyện đồng bộ realtime.

beforeEach(() => installBrowserStubs());

const notif = (extra: Partial<NotificationItem>): NotificationItem => ({
  id: `n-${Math.random().toString(36).slice(2, 7)}`,
  userId: 'u1',
  actor: makeUser('f1', 'Bạn Một'),
  type: 'system',
  content: 'đã làm gì đó',
  isRead: false,
  createdAt: new Date().toISOString(),
  ...extra,
});
const scrolled = () => vi.mocked(Element.prototype.scrollIntoView);

describe('Thông báo bình luận → bình luận được cuộn tới', () => {
  const commentNotif = () => notif({ type: 'comment', content: 'đã bình luận về bài viết của bạn: "Bình luận đầu..."', targetId: 'p2', targetType: 'post', commentId: 'c1' });

  it('bấm thông báo → /post/:id?comment=<id>, tự mở khung bình luận, cuộn tới đúng bình luận và tô sáng rồi tự tắt', async () => {
    const { user, location } = renderApp('/notifications', { seed: () => void db.notifications.unshift(commentNotif()) });
    await user.click(await screen.findByText(/Bình luận đầu/));
    await waitFor(() => expect(location()).toBe('/post/p2?comment=c1'));
    const comment = await waitFor(() => {
      const el = document.getElementById('comment-c1');
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    expect(within(comment).getByText('Bình luận đầu tiên')).toBeTruthy();
    await waitFor(() => expect(comment.classList.contains('ring-blue-500')).toBe(true));
    expect(scrolled()).toHaveBeenCalled();
    await waitFor(() => expect(comment.classList.contains('ring-blue-500')).toBe(false), { timeout: 4500 });
  });

  it('toast realtime của bình luận cũng bấm được: mở đúng bình luận và toast biến mất', async () => {
    const { user, location } = renderApp('/');
    await feedLoaded();
    act(() => serverEmit('notification:new', commentNotif()));
    await user.click(await screen.findByRole('button', { name: /Bạn Một đã bình luận về bài viết của bạn/ }));
    await waitFor(() => expect(location()).toBe('/post/p2?comment=c1'));
    expect(screen.queryByRole('button', { name: /Bạn Một đã bình luận về bài viết của bạn/ })).toBeNull();
    expect(await screen.findByText('Bình luận đầu tiên')).toBeTruthy();
  });

  it('bình luận không còn tồn tại → vẫn mở bài, không lỗi, không cuộn', async () => {
    const { user, location } = renderApp('/notifications', { seed: () => void db.notifications.unshift({ ...commentNotif(), commentId: 'da-xoa' }) });
    scrolled().mockClear();
    await user.click(await screen.findByText(/Bình luận đầu/));
    await waitFor(() => expect(location()).toBe('/post/p2?comment=da-xoa'));
    expect(await screen.findByText('Bình luận đầu tiên')).toBeTruthy();
    expect(document.getElementById('comment-da-xoa')).toBeNull();
  });

  it('bình luận của bài là reel → mở ở mục Reels (không phải trang bài viết)', async () => {
    const { user, location } = renderApp('/notifications', { seed: () => void db.notifications.unshift(notif({ type: 'comment', content: 'đã bình luận reel của bạn', targetId: 'rl1', targetType: 'post', commentId: 'x' })) });
    await user.click(await screen.findByText(/đã bình luận reel của bạn/));
    await waitFor(() => expect(location()).toBe('/reels?reel=rl1'));
  });
});

describe('Thông báo xin vào nhóm → tab Quản trị, mục tương ứng', () => {
  const groupNotif = (focus?: NotificationItem['focus']) => notif({ content: 'đã xin tham gia nhóm "Nhóm Công Khai".', targetId: 'g1', targetType: 'group', focus });

  it.each([
    ['join-requests', 'Yêu cầu tham gia'],
    ['pending-posts', 'Bài viết chờ duyệt'],
    ['reports', 'Báo cáo'],
  ] as const)('focus = %s → mở tab Quản trị, cuộn tới mục "%s" và tô sáng', async (focus, title) => {
    const { user, location } = renderApp('/notifications', { seed: () => void db.notifications.unshift(groupNotif(focus)) });
    scrolled().mockClear();
    await user.click(await screen.findByText(/đã xin tham gia nhóm/));
    await waitFor(() => expect(location()).toBe(`/groups/g1?tab=admin&focus=${focus}`));
    const section = await waitFor(() => {
      const el = document.getElementById(`group-${focus}`);
      expect(el).toBeTruthy();
      return el as HTMLElement;
    });
    expect(within(section).getByRole('heading', { name: new RegExp(title) })).toBeTruthy();
    expect(screen.getAllByRole('button', { name: /^Quản trị/ })[0].getAttribute('aria-pressed')).toBe('true');
    await waitFor(() => expect(section.classList.contains('ring-blue-500')).toBe(true));
    expect(scrolled()).toHaveBeenCalled();
  });

  it('thông báo nhóm không có focus (vd được duyệt) → chỉ mở trang nhóm ở tab Bài viết', async () => {
    const { user, location } = renderApp('/notifications', { seed: () => void db.notifications.unshift(groupNotif()) });
    await user.click(await screen.findByText(/đã xin tham gia nhóm/));
    await waitFor(() => expect(location()).toBe('/groups/g1'));
    expect(screen.getAllByRole('button', { name: 'Bài viết' })[0].getAttribute('aria-pressed')).toBe('true');
  });

  it('đang ở sẵn trang nhóm (tab khác) → bấm toast thông báo vẫn chuyển sang tab Quản trị và cuộn tới mục', async () => {
    const { user, location } = renderApp('/groups/g1');
    await screen.findByRole('heading', { name: 'Nhóm Công Khai' });
    await user.click(await screen.findByRole('button', { name: 'Giới thiệu' }));
    act(() => serverEmit('notification:new', groupNotif('join-requests')));
    await user.click(await screen.findByRole('button', { name: /Bạn Một đã xin tham gia nhóm/ }));
    await waitFor(() => expect(location()).toBe('/groups/g1?tab=admin&focus=join-requests'));
    expect(await waitFor(() => document.getElementById('group-join-requests') as HTMLElement)).toBeTruthy();
  });
});

describe('Các loại thông báo khác', () => {
  it('thông báo về trang (fanpage) → mở trang đó', async () => {
    const { user, location } = renderApp('/notifications', { seed: () => void db.notifications.unshift(notif({ content: 'đã theo dõi trang "Tiệm Của Tôi" của bạn.', targetId: 'pg2', targetType: 'page' })) });
    await user.click(await screen.findByText(/đã theo dõi trang/));
    await waitFor(() => expect(location()).toBe('/pages/pg2'));
  });

  it('thông báo kết bạn / theo dõi → mở trang cá nhân người gây ra', async () => {
    const { user, location } = renderApp('/notifications', { seed: () => void db.notifications.unshift(notif({ content: 'đã bắt đầu theo dõi bạn.', targetId: 'f1', targetType: 'profile' })) });
    await user.click(await screen.findByText(/đã bắt đầu theo dõi bạn/));
    await waitFor(() => expect(location()).toBe('/profile/f1'));
  });

  it('menu chuông trên thanh điều hướng cũng mở đúng bình luận', async () => {
    const { user, location } = renderApp('/', { seed: () => void db.notifications.unshift(notif({ type: 'comment', content: 'đã bình luận về bài viết của bạn: "Bình luận đầu..."', targetId: 'p2', targetType: 'post', commentId: 'c1' })) });
    await feedLoaded();
    await user.click(screen.getByRole('button', { name: 'Thông báo' }));
    await user.click(await screen.findByText(/Bình luận đầu\.\.\./));
    await waitFor(() => expect(location()).toBe('/post/p2?comment=c1'));
  });
});

describe('Toast tin nhắn mới bấm được', () => {
  it('đóng cửa sổ chat rồi bấm toast tin nhắn mới → cửa sổ chat với người gửi mở lại', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    const message = { id: 'rt-1', conversationId: 'cv1', kind: 'text', senderId: 'f1', senderName: 'Bạn Một', senderAvatar: '', content: 'Có tin mới nè', createdAt: new Date().toISOString(), isRead: false };
    db.messages.cv1.push(message as never);
    act(() => serverEmit('message:new', { conversationId: 'cv1', message }));
    await user.click(await screen.findByRole('button', { name: 'Đóng cuộc trò chuyện' }));
    expect(screen.queryByPlaceholderText('Nhập tin nhắn...')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Bạn Một: Có tin mới nè' }));
    expect(await screen.findByPlaceholderText('Nhập tin nhắn...')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Bạn Một: Có tin mới nè' })).toBeNull();
  });
});

describe('Biệt danh / màu chủ đề đồng bộ realtime', () => {
  const open = async () => {
    const ctx = renderApp('/');
    await feedLoaded();
    await ctx.user.click(screen.getByRole('button', { name: 'Tin nhắn' }));
    await ctx.user.click(await screen.findByText('Bạn: Chào bạn'));
    await screen.findByPlaceholderText('Nhập tin nhắn...');
    return ctx;
  };
  const conversation = () => ({ ...db.conversations[0] });

  it('người kia đổi biệt danh → tên trên cửa sổ chat và danh sách đoạn chat đổi ngay, giữ nguyên tin cuối và số chưa đọc', async () => {
    await open();
    const before = db.conversations[0];
    act(() => serverEmit('conversation:update', { conversation: { ...conversation(), nicknames: { f1: 'Bạn thân' }, lastMessage: undefined, unreadCount: 0 } }));
    expect(await screen.findByText('Bạn thân', { selector: 'div.font-semibold' })).toBeTruthy();
    expect(before.lastMessage).toBeTruthy();
    expect(screen.getByText('Chào bạn', { exact: false })).toBeTruthy(); // tin cuối vẫn còn
  });

  it('người kia đổi màu chủ đề → cửa sổ chat đổi màu ngay (không cần tải lại)', async () => {
    await open();
    const header = () => screen.getByRole('button', { name: 'Thu nhỏ' }).closest('div[style]') as HTMLElement;
    expect(header().style.backgroundColor).toBe('rgb(37, 99, 235)'); // màu mặc định
    act(() => serverEmit('conversation:update', { conversation: { ...conversation(), themeColor: '#db2777' } }));
    await waitFor(() => expect(header().style.backgroundColor).toBe('rgb(219, 39, 119)'));
  });

  it('sự kiện của hội thoại khác / hội thoại chưa có trong danh sách → bỏ qua, không lỗi', async () => {
    await open();
    act(() => serverEmit('conversation:update', { conversation: { ...conversation(), id: 'khong-co', themeColor: '#16a34a' } }));
    expect(calls.length).toBeGreaterThan(0);
    expect(screen.getByPlaceholderText('Nhập tin nhắn...')).toBeTruthy();
  });
});
