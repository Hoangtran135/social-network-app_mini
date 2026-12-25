// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, screen, waitFor, within, act, fireEvent } from './harness';
import { db, calls, serverEmit, makeUser } from './fakeServer';
import { conversationLook } from '../../src/utils/conversationLook';
import type { Conversation, GroupEvent, ScheduledPost } from '../../src/types';

// Giao diện các chức năng thêm của Trang: nhắn tin cho trang, mời bạn bè theo dõi, vai trò biên tập viên / kiểm duyệt viên
// (nút, tab Quản trị hiện theo vai trò), bài hẹn giờ, tab Sự kiện, và tên / ảnh của cuộc trò chuyện với trang.
// Dữ liệu mặc định (fakeServer.seedPages): pg1 (f1 là chủ, tôi chưa theo dõi); pg2 (tôi là chủ, f2 là quản trị viên);
// pg3 (f2 là chủ, tôi đang theo dõi).

beforeEach(() => installBrowserStubs());

type Ctx = ReturnType<typeof renderApp>['user'];
const confirmDialog = async (user: Ctx, button = 'Đồng ý') => user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: button }));
const tab = (name: string) => screen.findByRole('button', { name });

/** Giao cho tôi (u1) vai trò biên tập viên / kiểm duyệt viên ở một trang trước khi ứng dụng tải. */
const myRoleIn = (pageId: string, role: 'editor' | 'moderator') => () => {
  db.pageRoles[pageId] = { ...db.pageRoles[pageId], u1: role };
};

const scheduledOf = (id: string, extra: Partial<ScheduledPost> = {}): ScheduledPost => ({
  id, content: `Bài hẹn ${id}`, images: [], hasPoll: false, publishAt: new Date(Date.now() + 86_400_000).toISOString(), createdAt: new Date().toISOString(), ...extra,
});
const pageEvent = (id: string, pageId = 'pg1'): GroupEvent => ({
  id, pageId, title: `Sự kiện ${id}`, description: '', location: '', startsAt: new Date(Date.now() + 86_400_000).toISOString(), goingCount: 0, interestedCount: 0, myStatus: null, ended: false,
});

describe('Nhắn tin cho trang', () => {
  it('người xem bấm "Nhắn tin" → mở cửa sổ chat với trang; bấm lần nữa dùng lại cuộc trò chuyện đó', async () => {
    const { user } = renderApp('/pages/pg1');
    await user.click(await screen.findByRole('button', { name: 'Nhắn tin' }));
    expect(await screen.findByPlaceholderText('Nhập tin nhắn...')).toBeTruthy();
    expect(screen.getByText('Tin nhắn với trang')).toBeTruthy();
    expect(db.conversations.filter((c) => c.page?.id === 'pg1')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Nhắn tin' }));
    expect(db.conversations.filter((c) => c.page?.id === 'pg1')).toHaveLength(1);
  });

  it('menu cửa sổ chat với trang có "Xem trang", không có mục thành viên / đổi tên / rời nhóm', async () => {
    const { user, location } = renderApp('/pages/pg1');
    await user.click(await screen.findByRole('button', { name: 'Nhắn tin' }));
    await user.click(await screen.findByRole('button', { name: 'Tuỳ chọn' }));
    expect(screen.queryByText('Thành viên nhóm')).toBeNull();
    expect(screen.queryByText(/Rời nhóm/)).toBeNull();
    await user.click(screen.getByRole('link', { name: 'Xem trang' }));
    await waitFor(() => expect(location()).toBe('/pages/pg1'));
  });

  it('mở lỗi thì báo lỗi, không mở cửa sổ chat', async () => {
    const { user } = renderApp('/pages/pg1');
    db.failNext.add('POST /pages/pg1/message');
    await user.click(await screen.findByRole('button', { name: 'Nhắn tin' }));
    expect(await screen.findByText('Lỗi máy chủ giả lập')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Nhập tin nhắn...')).toBeNull();
  });

  it('người trong đội quản lý không thấy nút "Nhắn tin"', async () => {
    renderApp('/pages/pg2');
    await screen.findByRole('heading', { name: 'Tiệm Của Tôi' });
    expect(screen.queryByRole('button', { name: 'Nhắn tin' })).toBeNull();
  });
});

describe('Tên và ảnh của cuộc trò chuyện (conversationLook)', () => {
  const me = makeUser('u1', 'Tôi');
  const customer = makeUser('c1', 'Khách Hàng', { avatar: '/khach.png' });
  const base: Conversation = { id: 'cv1', isGroup: true, participants: [me, customer], nicknames: {}, unreadCount: 0, updatedAt: new Date().toISOString() };

  it('chat 1-1: người kia, ưu tiên biệt danh', () => {
    const direct = { ...base, isGroup: false, nicknames: { c1: 'Khách quen' } };
    expect(conversationLook(direct, 'u1')).toEqual({ partner: customer, title: 'Khách quen', avatar: '/khach.png' });
    expect(conversationLook({ ...direct, nicknames: {} }, 'u1').title).toBe('Khách Hàng');
  });

  it('tin nhắn với trang: khách thấy tên + ảnh trang; đội quản lý thấy "Tên khách · Tên trang"', () => {
    const pageChat = { ...base, name: 'Tiệm Hoa', avatar: '/tiem.png', page: { id: 'pg9', name: 'Tiệm Hoa' }, customerId: 'c1' };
    expect(conversationLook(pageChat, 'c1')).toEqual({ title: 'Tiệm Hoa', avatar: '/tiem.png' });
    expect(conversationLook(pageChat, 'u1')).toEqual({ title: 'Khách Hàng · Tiệm Hoa', avatar: '/khach.png' });
    // Khách đã rời / không còn trong danh sách → ghi chung là "Khách"
    expect(conversationLook({ ...pageChat, participants: [me] }, 'u1').title).toBe('Khách · Tiệm Hoa');
  });

  it('nhóm chat: tên và ảnh của nhóm (chưa đặt tên thì để trống)', () => {
    expect(conversationLook({ ...base, name: 'Hội bạn', avatar: '/hoi.png' }, 'u1')).toEqual({ title: 'Hội bạn', avatar: '/hoi.png' });
    expect(conversationLook(base, 'u1').title).toBe('');
  });
});

describe('Mời bạn bè theo dõi trang', () => {
  it('chưa theo dõi thì không có nút "Mời bạn bè"; theo dõi xong thì có', async () => {
    const { user } = renderApp('/pages/pg1');
    await screen.findByRole('heading', { name: 'Trang Công Nghệ' });
    expect(screen.queryByRole('button', { name: 'Mời bạn bè' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Theo dõi' }));
    expect(await screen.findByRole('button', { name: 'Mời bạn bè' })).toBeTruthy();
  });

  it('người theo dõi chọn bạn → gửi lời mời; mời lại cùng người → báo không cần mời nữa', async () => {
    const { user } = renderApp('/pages/pg3');
    await user.click(await screen.findByRole('button', { name: 'Mời bạn bè' }));
    const dialog = await screen.findByRole('dialog', { name: 'Mời bạn bè theo dõi trang' });
    expect(within(dialog).getByText('Mời bạn bè theo dõi Trang Đã Theo Dõi')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: /Bạn Một/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Gửi lời mời (1)' }));
    expect(await screen.findByText('Đã gửi lời mời tới 1 người.')).toBeTruthy();
    expect(calls.find((c) => c.method === 'POST' && c.path === '/pages/pg3/invites')!.body).toEqual({ userIds: ['f1'] });

    await user.click(screen.getByRole('button', { name: 'Mời bạn bè' }));
    const again = await screen.findByRole('dialog', { name: 'Mời bạn bè theo dõi trang' });
    await user.click(within(again).getByRole('button', { name: /Bạn Một/ }));
    await user.click(within(again).getByRole('button', { name: 'Gửi lời mời (1)' }));
    expect(await screen.findByText('Những người này không cần mời nữa (đã tham gia, đã theo dõi hoặc vừa được mời).')).toBeTruthy();
  });

  it('chủ trang cũng mời được (không cần theo dõi)', async () => {
    renderApp('/pages/pg2');
    expect(await screen.findByRole('button', { name: 'Mời bạn bè' })).toBeTruthy();
  });
});

describe('Vai trò biên tập viên / kiểm duyệt viên', () => {
  it('biên tập viên: nhãn vai trò, có ô đăng bài; tab Quản trị có thống kê, bài hẹn giờ, đội quản lý — không có thông tin trang, người theo dõi', async () => {
    const { user } = renderApp('/pages/pg1', { seed: myRoleIn('pg1', 'editor') });
    expect(await screen.findByText('Biên tập viên')).toBeTruthy();
    expect(await screen.findByText('Đăng gì đó với tư cách Trang Công Nghệ...')).toBeTruthy();
    await user.click(await tab('Quản trị'));
    expect(await screen.findByText('Bài hẹn giờ')).toBeTruthy();
    expect(await screen.findByText('Vai trò trên trang')).toBeTruthy();
    expect(await screen.findByText('Thống kê trang')).toBeTruthy();
    expect(screen.queryByText('Thông tin trang')).toBeNull();
    expect(screen.queryByText(/Người theo dõi \(/)).toBeNull();
    expect(screen.queryByRole('button', { name: 'Xoá trang' })).toBeNull();
    const team = screen.getByRole('list', { name: 'Đội quản lý trang' });
    expect(within(team).getByText('Biên tập viên')).toBeTruthy();
    expect(within(team).getByRole('button', { name: 'Rời vai trò' })).toBeTruthy();
  });

  it('kiểm duyệt viên: không có ô đăng bài, không có bài hẹn giờ; vẫn xem thống kê và tự rời vai trò được', async () => {
    const { user } = renderApp('/pages/pg1', { seed: myRoleIn('pg1', 'moderator') });
    expect(await screen.findByText('Kiểm duyệt viên')).toBeTruthy();
    expect(screen.queryByText('Đăng gì đó với tư cách Trang Công Nghệ...')).toBeNull();
    await user.click(await tab('Quản trị'));
    expect(await screen.findByText('Thống kê trang')).toBeTruthy();
    expect(screen.queryByText('Bài hẹn giờ')).toBeNull();
    const team = screen.getByRole('list', { name: 'Đội quản lý trang' });
    await user.click(within(team).getByRole('button', { name: 'Rời vai trò' }));
    await confirmDialog(user);
    expect(await screen.findByText('Bạn đã rời vai trò kiểm duyệt viên.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Quản trị' })).toBeNull());
  });
});

describe('Bài hẹn giờ', () => {
  const openScheduled = async (seed?: () => void) => {
    const ctx = renderApp('/pages/pg2', { seed });
    await ctx.user.click(await tab('Quản trị'));
    const section = (await screen.findByText('Bài hẹn giờ')).closest('section')!;
    return { ...ctx, section };
  };

  it('chưa có bài → câu trống; mặc định giờ đăng là khoảng 1 giờ nữa', async () => {
    const { section } = await openScheduled();
    expect(await within(section).findByText('Chưa có bài nào đang chờ đăng.')).toBeTruthy();
    const when = new Date((within(section).getByLabelText('Thời gian đăng') as HTMLInputElement).value).getTime();
    expect(Math.abs(when - (Date.now() + 3_600_000))).toBeLessThan(2 * 60_000);
    expect((within(section).getByRole('button', { name: 'Hẹn giờ đăng' }) as HTMLButtonElement).disabled).toBe(true);
  });

  it('viết bài + chọn giờ → hẹn giờ; bài hiện trong danh sách chờ, ô nhập được xoá', async () => {
    const { user, section } = await openScheduled();
    await user.type(within(section).getByLabelText('Nội dung bài hẹn giờ'), 'Khai trương cuối tuần');
    fireEvent.change(within(section).getByLabelText('Thời gian đăng'), { target: { value: '2099-01-02T09:30' } });
    await user.click(within(section).getByRole('button', { name: 'Hẹn giờ đăng' }));
    expect(await screen.findByText(/Đã hẹn đăng lúc 09:30/)).toBeTruthy();
    const body = calls.find((c) => c.method === 'POST' && c.path === '/pages/pg2/scheduled')!.body as { content: string; publishAt: string };
    expect(body.content).toBe('Khai trương cuối tuần');
    expect(new Date(body.publishAt).getTime()).toBe(new Date('2099-01-02T09:30').getTime());
    const list = within(section).getByRole('list', { name: 'Bài đang chờ đăng' });
    expect(await within(list).findByText('Khai trương cuối tuần')).toBeTruthy();
    expect(within(list).getByText(/Trần Xuân Hoàng hẹn/)).toBeTruthy();
    expect((within(section).getByLabelText('Nội dung bài hẹn giờ') as HTMLTextAreaElement).value).toBe('');
  });

  it('giờ quá gần → báo lỗi của server, giữ nguyên nội dung', async () => {
    const { user, section } = await openScheduled();
    await user.type(within(section).getByLabelText('Nội dung bài hẹn giờ'), 'Gấp quá');
    const soon = new Date(Date.now() + 60_000);
    const local = new Date(soon.getTime() - soon.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    fireEvent.change(within(section).getByLabelText('Thời gian đăng'), { target: { value: local } });
    await user.click(within(section).getByRole('button', { name: 'Hẹn giờ đăng' }));
    expect(await screen.findByText('Hãy hẹn giờ đăng sau ít nhất 5 phút nữa.')).toBeTruthy();
    expect((within(section).getByLabelText('Nội dung bài hẹn giờ') as HTMLTextAreaElement).value).toBe('Gấp quá');
  });

  it('"Đăng ngay" → bài lên trang và rời danh sách chờ; bài không có chữ ghi rõ là chỉ có ảnh / video', async () => {
    const seed = () => void (db.scheduled.pg2 = [scheduledOf('sp1'), scheduledOf('sp2', { content: '' })]);
    const { user, section } = await openScheduled(seed);
    expect(await within(section).findByText('(Bài chỉ có ảnh / video / bình chọn)')).toBeTruthy();
    const row = (await within(section).findByText('Bài hẹn sp1')).closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Đăng ngay' }));
    expect(await screen.findByText('Đã đăng bài lên trang.')).toBeTruthy();
    await waitFor(() => expect(within(section).queryByText('Bài hẹn sp1')).toBeNull());
    expect(db.posts.some((p) => p.pageId === 'pg2' && p.content === 'Bài hẹn sp1')).toBe(true);
  });

  it('"Huỷ" hỏi xác nhận; Huỷ giữ lại, Đồng ý xoá bài hẹn', async () => {
    const { user, section } = await openScheduled(() => void (db.scheduled.pg2 = [scheduledOf('sp1')]));
    const row = (await within(section).findByText('Bài hẹn sp1')).closest('li')!;
    await user.click(within(row).getByRole('button', { name: 'Huỷ' }));
    await confirmDialog(user, 'Huỷ');
    expect(within(section).getByText('Bài hẹn sp1')).toBeTruthy();
    await user.click(within(row).getByRole('button', { name: 'Huỷ' }));
    await confirmDialog(user);
    expect(await screen.findByText('Đã huỷ bài hẹn giờ.')).toBeTruthy();
    await waitFor(() => expect(within(section).queryByText('Bài hẹn sp1')).toBeNull());
  });

  it('tải lỗi → báo lỗi, bấm thử lại thì tải được', async () => {
    const { user, section } = await openScheduled(() => {
      db.scheduled.pg2 = [scheduledOf('sp1')];
      db.failNext.add('GET /pages/pg2/scheduled');
    });
    expect(await within(section).findByText('Không tải được bài hẹn giờ')).toBeTruthy();
    await user.click(within(section).getByRole('button', { name: 'Thử lại' }));
    expect(await within(section).findByText('Bài hẹn sp1')).toBeTruthy();
  });
});

describe('Sự kiện của trang', () => {
  it('người xem: thấy sự kiện, bấm "Sẽ tham gia" được nhưng không tạo / xoá được', async () => {
    const { user } = renderApp('/pages/pg1', { seed: () => void (db.events.pg1 = [pageEvent('a')]) });
    await user.click(await tab('Sự kiện'));
    const card = await screen.findByLabelText('Sự kiện Sự kiện a');
    expect(screen.queryByRole('button', { name: 'Tạo sự kiện' })).toBeNull();
    expect(within(card).queryByRole('button', { name: /Xoá/ })).toBeNull();
    await user.click(within(card).getByRole('button', { name: 'Sẽ tham gia' }));
    await waitFor(() => expect(calls.find((c) => c.path === '/pages/pg1/events/a/rsvp')?.body).toEqual({ status: 'going' }));
  });

  it('chủ trang tạo sự kiện → gửi tới API của trang và hiện trong danh sách', async () => {
    const { user } = renderApp('/pages/pg2');
    await user.click(await tab('Sự kiện'));
    expect(await screen.findByText(/Hãy tạo sự kiện đầu tiên/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Tạo sự kiện' }));
    await user.type(screen.getByLabelText(/Tên sự kiện/), 'Ra mắt sản phẩm');
    fireEvent.change(screen.getByLabelText(/^Bắt đầu/), { target: { value: '2099-03-01T19:00' } });
    await user.click(screen.getByRole('button', { name: 'Tạo sự kiện' }));
    expect(await screen.findByText('Đã tạo sự kiện.')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/pages/pg2/events')).toBe(true);
    expect(await screen.findByLabelText('Sự kiện Ra mắt sản phẩm')).toBeTruthy();
  });

  it('server báo trang có sự kiện mới (page:changed, what = events) → tự tải lại; tin của trang khác thì bỏ qua', async () => {
    const { user } = renderApp('/pages/pg1');
    await user.click(await tab('Sự kiện'));
    await screen.findByText('Chưa có sự kiện nào sắp diễn ra');
    db.events.pg1 = [pageEvent('moi')];
    act(() => serverEmit('page:changed', { pageId: 'pg9', what: 'events' }));
    act(() => serverEmit('page:changed', { pageId: 'pg1', what: 'info' }));
    expect(screen.queryByLabelText('Sự kiện Sự kiện moi')).toBeNull();
    act(() => serverEmit('page:changed', { pageId: 'pg1', what: 'events' }));
    expect(await screen.findByLabelText('Sự kiện Sự kiện moi')).toBeTruthy();
  });
});
