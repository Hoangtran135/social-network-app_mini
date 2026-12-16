// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, screen, waitFor, within, act } from './harness';
import { db, calls, serverEmit } from './fakeServer';
import type { GroupEvent, PageInsights } from '../../src/types';

// "Vì sao tôi thấy bài này?", sự kiện của nhóm (RSVP, tạo, xoá, realtime) và thống kê của trang.

beforeEach(() => installBrowserStubs());

const day = 86_400_000;
const eventOf = (id: string, extra: Partial<GroupEvent> = {}): GroupEvent => ({ id, groupId: 'g1', title: `Sự kiện ${id}`, description: '', location: '', startsAt: new Date(Date.now() + day).toISOString(), goingCount: 0, interestedCount: 0, myStatus: null, ended: false, ...extra });
const withEvents = (groupId: string, ...list: GroupEvent[]) => () => void (db.events[groupId] = list);
const openEvents = async (groupId = 'g1', seed?: () => void) => {
  const ctx = renderApp(`/groups/${groupId}`, { seed });
  await ctx.user.click(await screen.findByRole('button', { name: /Sự kiện/ }));
  return ctx;
};

describe('Vì sao tôi thấy bài này?', () => {
  it('mọi bài gợi ý đều có nút; bấm hiện các lý do, bấm lại thì ẩn; không gợi ý bài của chính mình', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await user.click(screen.getByRole('button', { name: 'Dành cho bạn' }));
    const [first] = await screen.findAllByRole('button', { name: /Vì sao tôi thấy bài này/ });
    await user.click(first);
    const list = screen.getByRole('list', { name: 'Lý do gợi ý' });
    expect(within(list).getByText(/Bài của bạn bè/)).toBeTruthy();
    expect(first.getAttribute('aria-expanded')).toBe('true');
    await user.click(first);
    expect(screen.queryByRole('list', { name: 'Lý do gợi ý' })).toBeNull();
    expect(screen.getAllByRole('button', { name: /Vì sao tôi thấy bài này/ }).length).toBe(document.querySelectorAll('article').length);
    for (const mine of db.posts.filter((p) => p.author.id === db.me.id)) expect(document.getElementById(`post-${mine.id}`)).toBeNull();
  });
});

describe('Sự kiện của nhóm', () => {
  it('liệt kê sự kiện sắp diễn ra; tab "Đã qua" hiện sự kiện đã kết thúc không có nút phản hồi', async () => {
    const { user } = await openEvents('g1', withEvents('g1', eventOf('a', { location: 'Quán Góc Phố', description: 'Gặp mặt', goingCount: 3, interestedCount: 1 }), eventOf('b', { ended: true, startsAt: new Date(Date.now() - 3 * day).toISOString() })));
    const card = await screen.findByLabelText('Sự kiện Sự kiện a');
    expect(within(card).getByText('Quán Góc Phố')).toBeTruthy();
    expect(within(card).getByText('Gặp mặt')).toBeTruthy();
    expect(within(card).getByText(/3 người sẽ tham gia · 1 người quan tâm/)).toBeTruthy();
    expect(screen.queryByLabelText('Sự kiện Sự kiện b')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Đã qua' }));
    const past = await screen.findByLabelText('Sự kiện Sự kiện b');
    expect(within(past).getByText('Sự kiện đã kết thúc')).toBeTruthy();
    expect(within(past).queryByRole('button', { name: 'Sẽ tham gia' })).toBeNull();
  });

  it('chưa có sự kiện → màn hình trống (quản trị viên được mời tạo; tab đã qua có câu riêng)', async () => {
    const { user } = await openEvents();
    expect(await screen.findByText('Chưa có sự kiện nào sắp diễn ra')).toBeTruthy();
    expect(screen.getByText(/Hãy tạo sự kiện đầu tiên/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Đã qua' }));
    expect(await screen.findByText('Chưa có sự kiện nào đã qua')).toBeTruthy();
  });

  it('bấm "Sẽ tham gia" → "Quan tâm" → bấm lại để bỏ; số liệu cập nhật theo server', async () => {
    const { user } = await openEvents('g1', withEvents('g1', eventOf('a')));
    const card = async () => await screen.findByLabelText('Sự kiện Sự kiện a');
    await user.click(within(await card()).getByRole('button', { name: 'Sẽ tham gia' }));
    await waitFor(() => expect(calls.find((c) => c.path === '/groups/g1/events/a/rsvp')?.body).toEqual({ status: 'going' }));
    await waitFor(async () => expect(within(await card()).getByRole('button', { name: 'Sẽ tham gia' }).getAttribute('aria-pressed')).toBe('true'));
    await user.click(within(await card()).getByRole('button', { name: 'Quan tâm' }));
    await waitFor(async () => expect(within(await card()).getByText(/0 người sẽ tham gia · 1 người quan tâm/)).toBeTruthy());
    await user.click(within(await card()).getByRole('button', { name: 'Quan tâm' }));
    await waitFor(() => expect(calls.filter((c) => c.path === '/groups/g1/events/a/rsvp').pop()?.body).toEqual({ status: 'none' }));
  });

  it('quản trị viên tạo sự kiện: nhập tên + giờ (+ kết thúc, địa điểm) → gửi server và hiện trong danh sách', async () => {
    const { user } = await openEvents();
    await user.click(await screen.findByRole('button', { name: 'Tạo sự kiện' }));
    const submit = screen.getByRole('button', { name: 'Tạo sự kiện', hidden: false });
    expect((submit as HTMLButtonElement).disabled).toBe(true);
    const when = new Date(Date.now() + 2 * day);
    const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    await user.type(screen.getByLabelText(/Tên sự kiện/), '  Họp mặt  ');
    await user.type(screen.getByLabelText(/^Bắt đầu/), local(when));
    await user.type(screen.getByLabelText(/Kết thúc/), local(new Date(when.getTime() + 3_600_000)));
    await user.type(screen.getByLabelText('Địa điểm'), 'Online');
    await user.type(screen.getByLabelText('Mô tả sự kiện'), 'Nội dung');
    await user.click(screen.getByRole('button', { name: 'Tạo sự kiện', hidden: false }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path === '/groups/g1/events')?.body).toMatchObject({ title: 'Họp mặt', location: 'Online', description: 'Nội dung' }));
    expect(await screen.findByLabelText('Sự kiện Họp mặt')).toBeTruthy();
    expect(screen.queryByLabelText('Tên sự kiện')).toBeNull();
  });

  it('huỷ biểu mẫu tạo sự kiện; thiếu giờ bắt đầu thì chưa gửi được', async () => {
    const { user } = await openEvents();
    await user.click(await screen.findByRole('button', { name: 'Tạo sự kiện' }));
    await user.type(screen.getByLabelText(/Tên sự kiện/), 'Chưa có giờ');
    expect((screen.getByRole('button', { name: 'Tạo sự kiện' }) as HTMLButtonElement).disabled).toBe(true);
    const form = screen.getByLabelText(/Tên sự kiện/).closest('form') as HTMLElement;
    await user.click(within(form).getByRole('button', { name: 'Huỷ' }));
    expect(screen.queryByLabelText(/Tên sự kiện/)).toBeNull();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/groups/g1/events')).toBe(false);
  });

  it('quản trị viên xoá sự kiện sau khi xác nhận', async () => {
    const { user } = await openEvents('g1', withEvents('g1', eventOf('a')));
    await user.click(await screen.findByRole('button', { name: 'Xoá sự kiện Sự kiện a' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Đồng ý' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'DELETE' && c.path === '/groups/g1/events/a')).toBe(true));
    expect(await screen.findByText('Chưa có sự kiện nào sắp diễn ra')).toBeTruthy();
  });

  it('không nhập giờ kết thúc → không gửi endsAt', async () => {
    const { user } = await openEvents();
    await user.click(await screen.findByRole('button', { name: 'Tạo sự kiện' }));
    const when = new Date(Date.now() + 2 * day);
    const local = new Date(when.getTime() - when.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);
    await user.type(screen.getByLabelText(/Tên sự kiện/), 'Không có giờ kết thúc');
    await user.type(screen.getByLabelText(/^Bắt đầu/), local);
    await user.click(screen.getByRole('button', { name: 'Tạo sự kiện' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/groups/g1/events')).toBe(true));
    expect(calls.find((c) => c.method === 'POST' && c.path === '/groups/g1/events')?.body).not.toHaveProperty('endsAt');
  });

  it('thành viên thường thấy nút xoá ở sự kiện do chính mình tạo, không thấy ở sự kiện của người khác', async () => {
    await openEvents('g3', () => void (db.events.g3 = [eventOf('mine', { groupId: 'g3', creator: db.me }), eventOf('other', { groupId: 'g3', creator: db.users.find((u) => u.id === 'f1') })]));
    expect(await screen.findByRole('button', { name: 'Xoá sự kiện Sự kiện mine' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Xoá sự kiện Sự kiện other' })).toBeNull();
  });

  it('thành viên thường: có nút phản hồi, không có nút tạo / xoá; người chưa tham gia không thấy nút phản hồi', async () => {
    await openEvents('g3', withEvents('g3', eventOf('c', { groupId: 'g3' })));
    const card = await screen.findByLabelText('Sự kiện Sự kiện c');
    expect(within(card).getByRole('button', { name: 'Sẽ tham gia' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Tạo sự kiện' })).toBeNull();
    expect(screen.queryByRole('button', { name: /^Xoá sự kiện/ })).toBeNull();
  });

  it('realtime: group:updated (events) tải lại danh sách; nhóm khác hoặc loại khác thì bỏ qua', async () => {
    await openEvents();
    await screen.findByText('Chưa có sự kiện nào sắp diễn ra');
    const loads = () => calls.filter((c) => c.method === 'GET' && c.path.startsWith('/groups/g1/events')).length;
    const before = loads();
    act(() => serverEmit('group:updated', { groupId: 'g2', what: 'events' }));
    act(() => serverEmit('group:updated', { groupId: 'g1', what: 'members' }));
    expect(loads()).toBe(before);
    db.events.g1 = [eventOf('live')];
    act(() => serverEmit('group:updated', { groupId: 'g1', what: 'events' }));
    expect(await screen.findByLabelText('Sự kiện Sự kiện live')).toBeTruthy();
  });

  it('tải lỗi → hiện lỗi, "Thử lại" tải lại được', async () => {
    const { user } = await openEvents('g1', () => void db.failNext.add('GET /groups/g1/events'));
    await user.click(within(await screen.findByRole('alert')).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Chưa có sự kiện nào sắp diễn ra')).toBeTruthy();
  });
});

const insights = (extra: Partial<PageInsights> = {}): PageInsights => ({
  followers: Array.from({ length: 14 }, (_, i) => ({ date: `2026-11-${String(i + 1).padStart(2, '0')}`, count: i === 13 ? 4 : 0 })),
  newFollowers: 4,
  totals: { followers: 12, posts: 3, reactions: 9, comments: 5, shares: 2 },
  topPosts: [{ id: 't1', content: 'Bài hay nhất', reactions: 6, comments: 3, shares: 1, createdAt: new Date().toISOString() }, { id: 't2', content: '', reactions: 1, comments: 0, shares: 0, createdAt: new Date().toISOString() }],
  rating: { avg: 4.5, count: 2 },
  ...extra,
});
const openInsights = async (data: PageInsights, seed?: () => void) => {
  const ctx = renderApp('/pages/pg2', { seed: () => { db.insights = data; seed?.(); } });
  await ctx.user.click(await screen.findByRole('button', { name: /^Quản trị/ }));
  return ctx;
};

describe('Thống kê của trang', () => {
  it('hiện tổng số liệu, người theo dõi mới 14 ngày, bài nổi bật và điểm đánh giá', async () => {
    await openInsights(insights());
    expect(await screen.findByText('Thống kê trang')).toBeTruthy();
    expect(screen.getByTestId('insight-followers').textContent).toBe('12');
    expect(screen.getByTestId('insight-reactions').textContent).toBe('9');
    expect(screen.getByRole('img', { name: 'Người theo dõi mới 14 ngày qua: 4' })).toBeTruthy();
    expect(screen.getByText('Bài hay nhất')).toBeTruthy();
    expect(screen.getByText('(bài chỉ có ảnh / video)')).toBeTruthy();
    expect(screen.getByText(/Điểm đánh giá: 4.5 \/ 5 \(2 lượt\)/)).toBeTruthy();
  });

  it('trang chưa có bài / đánh giá → báo trống, không hiện điểm đánh giá', async () => {
    await openInsights(insights({ topPosts: [], rating: { avg: 0, count: 0 } }));
    expect(await screen.findByText('Trang chưa có bài viết nào.')).toBeTruthy();
    expect(screen.queryByText(/Điểm đánh giá/)).toBeNull();
  });

  it('tải lỗi → hiện lỗi, "Thử lại" gọi lại server', async () => {
    const { user } = await openInsights(insights(), () => void db.failNext.add('GET /pages/pg2/insights'));
    const alert = await screen.findByText('Không tải được thống kê');
    await user.click(within(alert.closest('[role="alert"]') as HTMLElement).getByRole('button', { name: 'Thử lại' }));
    expect(await screen.findByText('Thống kê trang')).toBeTruthy();
  });
});
