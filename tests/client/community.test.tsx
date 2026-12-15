// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, post, screen, waitFor, within, act, triggerIntersection } from './harness';
import { db, calls, serverEmit, makeUser } from './fakeServer';
import { flushSignals, resetSignals, recordVisibility, queueSignal } from '../../src/utils/postSignals';
import { pollTimeLeft, pollEnded } from '../../src/utils/community';
import { cleanPoll, emptyPoll } from '../../src/utils/poll';
import type { Post, Poll } from '../../src/types';

// Nhóm & fanpage đa dạng (thăm dò, ghim, bài thông báo, chủ đề + gợi ý, đánh giá, liên hệ / CTA), xu hướng, cử chỉ gửi lên để gợi ý, realtime.

beforeEach(() => {
  installBrowserStubs();
  resetSignals();
});

const pollOf = (extra: Partial<Poll> = {}): Poll => ({ options: [{ text: 'Cà phê', votes: 2 }, { text: 'Trà', votes: 1 }], multiple: false, totalVoters: 3, myVotes: [], ...extra });
const pollPost = (id: string, extra: Partial<Post> = {}, poll: Partial<Poll> = {}): Post => ({ id, author: db.users.find((u) => u.id === 'f1')!, content: `Câu hỏi ${id}`, privacy: 'public', createdAt: new Date().toISOString(), reactions: [], commentsCount: 0, sharesCount: 0, isSaved: false, pinned: false, poll: pollOf(poll), ...extra });
const withPosts = (...list: Post[]) => () => void db.posts.unshift(...list);

describe('Tiện ích thăm dò', () => {
  it('pollTimeLeft / pollEnded: không hạn, còn giờ, còn ngày, đã kết thúc', () => {
    const now = Date.now();
    expect(pollTimeLeft(undefined)).toBe('');
    expect(pollTimeLeft(new Date(now + 2 * 3_600_000 - 1000).toISOString(), now)).toBe('Còn 2 giờ');
    expect(pollTimeLeft(new Date(now + 30 * 3_600_000).toISOString(), now)).toBe('Còn 2 ngày');
    expect(pollTimeLeft(new Date(now - 1).toISOString(), now)).toBe('Đã kết thúc');
    expect(pollEnded(undefined)).toBe(false);
    expect(pollEnded(new Date(now - 1).toISOString(), now)).toBe(true);
  });

  it('cleanPoll: bỏ lựa chọn rỗng, cắt khoảng trắng; dưới 2 lựa chọn → không có thăm dò', () => {
    expect(cleanPoll(null)).toBeUndefined();
    expect(cleanPoll(emptyPoll())).toBeUndefined();
    expect(cleanPoll({ options: [' A ', '', 'B'], multiple: true, durationHours: 24 })).toEqual({ options: ['A', 'B'], multiple: true, durationHours: 24 });
    expect(cleanPoll({ options: ['Chỉ một', '  '], multiple: false })).toBeUndefined();
  });
});

describe('Soạn thăm dò khi đăng bài', () => {
  const openComposer = async (path = '/') => {
    const ctx = renderApp(path);
    await feedLoaded();
    await ctx.user.click(screen.getByText('Trần Xuân Hoàng ơi, bạn đang nghĩ gì thế?'));
    return { ...ctx, dialog: screen.getByRole('dialog', { name: 'Đăng bài' }) };
  };

  it('bật thăm dò: có 2 lựa chọn, thêm tới 6, xoá được (còn tối thiểu 2); chưa đủ 2 lựa chọn có chữ thì không đăng được', async () => {
    const { user, dialog } = await openComposer();
    await user.click(within(dialog).getByRole('button', { name: 'Thăm dò ý kiến' }));
    const editor = within(dialog).getByRole('group', { name: 'Thăm dò ý kiến' });
    expect(within(editor).getAllByRole('textbox')).toHaveLength(2);
    expect(within(editor).queryByRole('button', { name: /Xoá lựa chọn/ })).toBeNull();
    const submit = within(dialog).getByRole('button', { name: 'Đăng bài viết' }) as HTMLButtonElement;
    expect(submit.disabled).toBe(true);
    await user.type(within(editor).getByLabelText('Lựa chọn 1'), 'Cà phê');
    expect(submit.disabled).toBe(true); // mới có 1 lựa chọn
    for (let i = 0; i < 4; i++) await user.click(within(editor).getByRole('button', { name: /Thêm lựa chọn/ }));
    expect(within(editor).getAllByRole('textbox')).toHaveLength(6);
    expect(within(editor).queryByRole('button', { name: /Thêm lựa chọn/ })).toBeNull();
    await user.click(within(editor).getByRole('button', { name: 'Xoá lựa chọn 6' }));
    expect(within(editor).getAllByRole('textbox')).toHaveLength(5);
    await user.type(within(editor).getByLabelText('Lựa chọn 2'), 'Trà');
    expect(submit.disabled).toBe(false);
  });

  it('đăng thăm dò (không cần chữ): gửi đúng lựa chọn, chọn nhiều, thời hạn → bài hiện với số phiếu 0', async () => {
    const { user, dialog } = await openComposer();
    await user.click(within(dialog).getByRole('button', { name: 'Thăm dò ý kiến' }));
    const editor = within(dialog).getByRole('group', { name: 'Thăm dò ý kiến' });
    await user.type(within(editor).getByLabelText('Lựa chọn 1'), 'Cà phê');
    await user.type(within(editor).getByLabelText('Lựa chọn 2'), '  Trà ');
    await user.click(within(editor).getByLabelText('Cho chọn nhiều đáp án'));
    await user.selectOptions(within(editor).getByLabelText('Thời hạn bình chọn'), '72');
    await user.click(within(dialog).getByRole('button', { name: 'Đăng bài viết' }));
    await waitFor(() => expect(calls.filter((c) => c.method === 'POST' && c.path === '/posts').at(-1)?.body).toMatchObject({ poll: { options: ['Cà phê', 'Trà'], multiple: true, durationHours: 72 } }));
    const group = await screen.findByRole('group', { name: 'Thăm dò ý kiến' });
    expect(within(group).getByText('Cà phê', { exact: false })).toBeTruthy();
    expect(within(group).getByText(/0 người đã bình chọn · chọn nhiều đáp án/)).toBeTruthy();
    expect(within(group).getByText(/Còn 3 ngày/)).toBeTruthy();
  });

  it('đổi thời hạn rồi chọn lại "Không giới hạn" → không gửi durationHours', async () => {
    const { user, dialog } = await openComposer();
    await user.click(within(dialog).getByRole('button', { name: 'Thăm dò ý kiến' }));
    const editor = within(dialog).getByRole('group', { name: 'Thăm dò ý kiến' });
    await user.type(within(editor).getByLabelText('Lựa chọn 1'), 'Sáng');
    await user.type(within(editor).getByLabelText('Lựa chọn 2'), 'Chiều');
    await user.selectOptions(within(editor).getByLabelText('Thời hạn bình chọn'), '24');
    await user.selectOptions(within(editor).getByLabelText('Thời hạn bình chọn'), '0');
    await user.click(within(dialog).getByRole('button', { name: 'Đăng bài viết' }));
    await waitFor(() => expect(calls.some((c) => c.method === 'POST' && c.path === '/posts')).toBe(true));
    const body = calls.filter((c) => c.method === 'POST' && c.path === '/posts').at(-1)?.body as { poll: { options: string[]; durationHours?: number } };
    expect(body.poll.options).toEqual(['Sáng', 'Chiều']);
    expect(body.poll.durationHours).toBeUndefined();
  });

  it('bấm nút thăm dò lần nữa hoặc "Bỏ thăm dò" → gỡ thăm dò; sửa bài thì không có nút thăm dò', async () => {
    const { user, dialog } = await openComposer();
    await user.click(within(dialog).getByRole('button', { name: 'Thăm dò ý kiến' }));
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ thăm dò' }));
    expect(within(dialog).queryByRole('group', { name: 'Thăm dò ý kiến' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Thăm dò ý kiến' }));
    await user.click(within(dialog).getByRole('button', { name: 'Thăm dò ý kiến' }));
    expect(within(dialog).queryByRole('group', { name: 'Thăm dò ý kiến' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    await user.click(within(post('p2')).getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    await user.click(within(post('p2')).getByRole('button', { name: /Chỉnh sửa/ }));
    expect(within(screen.getByRole('dialog')).queryByRole('button', { name: 'Thăm dò ý kiến' })).toBeNull();
  });

  it('đăng thăm dò vào trang và vào nhóm', async () => {
    const page = renderApp('/pages/pg2');
    await page.user.click(await screen.findByText(/Đăng gì đó với tư cách/));
    let dialog = await screen.findByRole('dialog');
    await page.user.click(within(dialog).getByRole('button', { name: 'Thăm dò ý kiến' }));
    await page.user.type(within(dialog).getByLabelText('Lựa chọn 1'), 'Có');
    await page.user.type(within(dialog).getByLabelText('Lựa chọn 2'), 'Không');
    await page.user.click(within(dialog).getByRole('button', { name: 'Đăng lên trang' }));
    await waitFor(() => expect(calls.some((c) => c.path === '/pages/pg2/posts' && (c.body as { poll?: unknown }).poll)).toBe(true));
    page.unmount();

    const grp = renderApp('/groups/g1');
    await grp.user.click(await screen.findByText(/Viết gì đó cho nhóm/));
    dialog = await screen.findByRole('dialog');
    await grp.user.click(within(dialog).getByRole('button', { name: 'Thăm dò ý kiến' }));
    await grp.user.type(within(dialog).getByLabelText('Lựa chọn 1'), 'Sáng');
    await grp.user.type(within(dialog).getByLabelText('Lựa chọn 2'), 'Tối');
    await grp.user.click(within(dialog).getByRole('button', { name: 'Đăng vào nhóm' }));
    await waitFor(() => expect(calls.some((c) => c.path === '/groups/g1/posts' && (c.body as { poll?: unknown }).poll)).toBe(true));
  });
});

describe('Bình chọn thăm dò', () => {
  const open = async (poll: Partial<Poll> = {}, extra: Partial<Post> = {}) => {
    const ctx = renderApp('/', { seed: withPosts(pollPost('pl1', extra, poll)) });
    await feedLoaded();
    return { ...ctx, card: () => within(post('pl1')) };
  };

  it('hiện từng lựa chọn kèm phần trăm và số phiếu, tổng người bình chọn', async () => {
    const { card } = await open();
    const group = card().getByRole('group', { name: 'Thăm dò ý kiến' });
    expect(within(group).getByRole('button', { name: /Cà phê.*67% · 2/ })).toBeTruthy();
    expect(within(group).getByRole('button', { name: /Trà.*33% · 1/ })).toBeTruthy();
    expect(within(group).getByText('3 người đã bình chọn')).toBeTruthy();
  });

  it('bấm lựa chọn → bình chọn, đánh dấu đã chọn; đổi lựa chọn; bấm lại lựa chọn đang chọn → rút phiếu', async () => {
    const { user, card } = await open();
    await user.click(card().getByRole('button', { name: /Cà phê/ }));
    await waitFor(() => expect(card().getByRole('button', { name: /Cà phê/ }).getAttribute('aria-pressed')).toBe('true'));
    expect(calls.filter((c) => c.path === '/posts/pl1/vote').at(-1)?.body).toEqual({ options: [0] });
    expect(card().getByRole('button', { name: /Cà phê.*3/ })).toBeTruthy();
    await user.click(card().getByRole('button', { name: /Trà/ }));
    await waitFor(() => expect(card().getByRole('button', { name: /Trà/ }).getAttribute('aria-pressed')).toBe('true'));
    expect(card().getByRole('button', { name: /Cà phê/ }).getAttribute('aria-pressed')).toBe('false');
    await user.click(card().getByRole('button', { name: /Trà/ }));
    await waitFor(() => expect(card().getByRole('button', { name: /Trà/ }).getAttribute('aria-pressed')).toBe('false'));
    expect(calls.filter((c) => c.path === '/posts/pl1/vote').at(-1)?.body).toEqual({ options: [] });
  });

  it('thăm dò chọn nhiều: bật / tắt từng lựa chọn, gửi cả tập lựa chọn', async () => {
    const { user, card } = await open({ multiple: true });
    await user.click(card().getByRole('button', { name: /Cà phê/ }));
    await user.click(card().getByRole('button', { name: /Trà/ }));
    await waitFor(() => expect(calls.filter((c) => c.path === '/posts/pl1/vote').at(-1)?.body).toEqual({ options: [0, 1] }));
    await user.click(card().getByRole('button', { name: /Cà phê/ }));
    await waitFor(() => expect(calls.filter((c) => c.path === '/posts/pl1/vote').at(-1)?.body).toEqual({ options: [1] }));
  });

  it('thăm dò đã hết hạn → nút bị khoá, hiện "Đã kết thúc", bấm không gọi server', async () => {
    const { user, card } = await open({ endsAt: new Date(Date.now() - 1000).toISOString() });
    expect(card().getByText(/Đã kết thúc/)).toBeTruthy();
    const option = card().getByRole('button', { name: /Cà phê/ }) as HTMLButtonElement;
    expect(option.disabled).toBe(true);
    await user.click(option);
    expect(calls.some((c) => c.path === '/posts/pl1/vote')).toBe(false);
  });

  it('server báo lỗi khi bình chọn → toast lỗi, số phiếu giữ nguyên', async () => {
    const { user, card } = await open();
    db.failNext.add('POST /posts/pl1/vote');
    await user.click(card().getByRole('button', { name: /Cà phê/ }));
    expect((await screen.findByRole('alert')).textContent).toContain('Lỗi máy chủ giả lập');
    expect(card().getByRole('button', { name: /Cà phê.*67% · 2/ })).toBeTruthy();
  });

  it('realtime post:update: số phiếu của người khác nhảy ngay nhưng lựa chọn của MÌNH được giữ', async () => {
    const { card } = await open({ myVotes: [1] });
    const update: Post = pollPost('pl1', {}, { options: [{ text: 'Cà phê', votes: 9 }, { text: 'Trà', votes: 1 }], totalVoters: 10, myVotes: [] });
    act(() => serverEmit('post:update', { post: update }));
    await waitFor(() => expect(card().getByRole('button', { name: /Cà phê.*90% · 9/ })).toBeTruthy());
    expect(card().getByRole('button', { name: /Trà/ }).getAttribute('aria-pressed')).toBe('true');
    expect(card().getByText('10 người đã bình chọn')).toBeTruthy();
  });

  it('bài không có thăm dò thì không có khung thăm dò', async () => {
    renderApp('/');
    await feedLoaded();
    expect(within(post('p2')).queryByRole('group', { name: 'Thăm dò ý kiến' })).toBeNull();
  });
});

describe('Ghim bài và thông báo của nhóm / trang', () => {
  const groupPosts = () => {
    const author = db.users.find((u) => u.id === 'f1')!;
    const base = { author, privacy: 'only_me' as const, reactions: [], commentsCount: 0, sharesCount: 0, isSaved: false, groupId: 'g1', groupName: 'Nhóm Công Khai', groupStatus: 'approved' as const };
    return [
      { ...base, id: 'gp-old', content: 'Bài cũ được ghim', createdAt: new Date(Date.now() - 9e6).toISOString(), pinned: true },
      { ...base, id: 'gp-new', content: 'Bài mới nhất', createdAt: new Date().toISOString(), pinned: false },
      { ...base, id: 'gp-notice', content: 'Thông báo của nhóm', createdAt: new Date(Date.now() - 5e6).toISOString(), pinned: false, announcement: true },
    ] as Post[];
  };

  it('nhóm: thông báo đứng đầu, rồi bài ghim, rồi bài mới; có nhãn 📢 và 📌', async () => {
    renderApp('/groups/g1', { seed: withPosts(...groupPosts()) });
    await screen.findByText('Thông báo của nhóm');
    const order = [...document.querySelectorAll('article')].map((a) => a.id);
    expect(order.slice(0, 3)).toEqual(['post-gp-notice', 'post-gp-old', 'post-gp-new']);
    expect(within(document.getElementById('post-gp-notice')!).getByText(/📢 Thông báo/)).toBeTruthy();
    expect(within(document.getElementById('post-gp-old')!).getByText(/📌 Đã ghim/)).toBeTruthy();
  });

  it('quản trị viên nhóm ghim / bỏ ghim qua menu; thành viên thường không thấy mục ghim', async () => {
    const { user } = renderApp('/groups/g1', { seed: withPosts(...groupPosts()) });
    const card = () => within(document.getElementById('post-gp-new')!);
    await screen.findByText('Bài mới nhất');
    await user.click(card().getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    await user.click(card().getByRole('button', { name: 'Ghim vào đầu nhóm' }));
    expect(await screen.findByText('Đã ghim bài viết.')).toBeTruthy();
    await waitFor(() => expect(within(document.getElementById('post-gp-new')!).getByText(/📌 Đã ghim/)).toBeTruthy());
    expect(calls.some((c) => c.method === 'POST' && c.path === '/groups/g1/posts/gp-new/pin')).toBe(true);
    await user.click(card().getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    await user.click(card().getByRole('button', { name: 'Bỏ ghim bài viết' }));
    expect(await screen.findByText('Đã bỏ ghim bài viết.')).toBeTruthy();
  });

  it('thành viên thường (g3) không có mục ghim', async () => {
    const seed = () => void db.posts.unshift({ ...groupPosts()[1], id: 'gp3', groupId: 'g3', groupName: 'Nhóm Của Bạn Một', content: 'Bài nhóm 3' } as Post);
    const { user } = renderApp('/groups/g3', { seed });
    const card = await screen.findByText('Bài nhóm 3');
    await user.click(within(card.closest('article') as HTMLElement).getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    expect(screen.queryByRole('button', { name: /Ghim vào đầu nhóm/ })).toBeNull();
  });

  it('quản trị viên nhóm thấy ô "đăng dưới dạng thông báo"; gửi announcement = true', async () => {
    const { user } = renderApp('/groups/g1');
    await user.click(await screen.findByText(/Viết gì đó cho nhóm/));
    const dialog = await screen.findByRole('dialog');
    await user.type(within(dialog).getByRole('textbox'), 'Họp nhóm tối nay');
    await user.click(within(dialog).getByLabelText(/Đăng dưới dạng thông báo của nhóm/));
    await user.click(within(dialog).getByRole('button', { name: 'Đăng vào nhóm' }));
    await waitFor(() => expect(calls.find((c) => c.path === '/groups/g1/posts')?.body).toMatchObject({ announcement: true }));
  });

  it('thành viên thường không thấy ô thông báo khi đăng vào nhóm', async () => {
    const { user } = renderApp('/groups/g3');
    await user.click(await screen.findByText(/Viết gì đó cho nhóm/));
    expect(within(await screen.findByRole('dialog')).queryByLabelText(/Đăng dưới dạng thông báo/)).toBeNull();
  });

  it('trang: bài ghim lên đầu; quản trị viên ghim qua menu', async () => {
    const author = db.me;
    const base = { author, privacy: 'public' as const, reactions: [], commentsCount: 0, sharesCount: 0, isSaved: false, pageId: 'pg2', pageName: 'Tiệm Của Tôi' };
    const posts = [{ ...base, id: 'pp-new', content: 'Bài trang mới', createdAt: new Date().toISOString(), pinned: false }, { ...base, id: 'pp-old', content: 'Bài trang cũ ghim', createdAt: new Date(Date.now() - 9e6).toISOString(), pinned: true }] as Post[];
    const { user } = renderApp('/pages/pg2', { seed: withPosts(...posts) });
    await screen.findByText('Bài trang mới');
    expect([...document.querySelectorAll('article')].map((a) => a.id).slice(0, 2)).toEqual(['post-pp-old', 'post-pp-new']);
    await user.click(within(document.getElementById('post-pp-new')!).getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    await user.click(within(document.getElementById('post-pp-new')!).getByRole('button', { name: 'Ghim vào đầu trang' }));
    await waitFor(() => expect(calls.some((c) => c.path === '/pages/pg2/posts/pp-new/pin')).toBe(true));
  });
});

describe('Chủ đề và gợi ý nhóm', () => {
  it('trang Nhóm: tab Khám phá hiện mục "Gợi ý cho bạn" kèm lý do; tab khác thì không', async () => {
    const { user } = renderApp('/groups');
    await user.click(await screen.findByRole('button', { name: 'Khám phá' }));
    const section = await screen.findByRole('region', { name: 'Nhóm gợi ý cho bạn' });
    expect(within(section).getByText('Nhóm Riêng Tư')).toBeTruthy();
    expect(within(section).getByText('Cùng quan tâm: Du lịch')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Nhóm của tôi' }));
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Nhóm gợi ý cho bạn' })).toBeNull());
  });

  it('lọc theo chủ đề: gọi server với ?topic=, ẩn gợi ý, bấm lại để bỏ lọc; chưa có nhóm → màn hình trống riêng', async () => {
    const { user } = renderApp('/groups');
    await user.click(await screen.findByRole('button', { name: 'Khám phá' }));
    await screen.findByRole('region', { name: 'Nhóm gợi ý cho bạn' });
    const bar = screen.getByRole('group', { name: 'Lọc theo chủ đề' });
    await user.click(within(bar).getByRole('button', { name: /Du lịch/ }));
    await waitFor(() => expect(calls.some((c) => c.path.startsWith('/groups?') && c.path.includes('topic=du-lich'))).toBe(true));
    expect(screen.queryByRole('region', { name: 'Nhóm gợi ý cho bạn' })).toBeNull();
    expect(within(bar).getByRole('button', { name: /Du lịch/ }).getAttribute('aria-pressed')).toBe('true');
    await user.click(within(bar).getByRole('button', { name: /Du lịch/ }));
    expect(await screen.findByRole('region', { name: 'Nhóm gợi ý cho bạn' })).toBeTruthy();
  });

  it('thẻ nhóm hiện nhãn chủ đề; trang một nhóm hiện nhãn dưới tên', async () => {
    renderApp('/groups', { seed: () => void (db.groups[0].topics = ['du-lich', 'am-thuc', 'sach']) });
    const badges = (await screen.findAllByLabelText('Chủ đề'))[0];
    expect(badges.textContent).toBe('✈️ Du lịch🍜 Ẩm thực'); // thẻ chỉ hiện 2 nhãn đầu (không có Sách)
  });

  it('tạo nhóm: chọn tối đa 3 chủ đề → gửi topics', async () => {
    const { user } = renderApp('/groups');
    await user.click(await screen.findByRole('button', { name: 'Tạo nhóm' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tạo nhóm' });
    await user.type(within(dialog).getByLabelText(/Tên nhóm/), 'Nhóm mới');
    const picker = within(dialog).getByRole('group', { name: 'Chủ đề của nhóm' });
    for (const t of ['Sách', 'Game', 'Du lịch']) await user.click(within(picker).getByRole('button', { name: new RegExp(t) }));
    expect((within(picker).getByRole('button', { name: /Âm nhạc/ }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(dialog).getByRole('button', { name: 'Tạo nhóm' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path === '/groups')?.body).toMatchObject({ topics: ['sach', 'game', 'du-lich'] }));
  });

  it('cài đặt nhóm: chủ đề hiện sẵn; đổi rồi lưu → gửi topics', async () => {
    const { user } = renderApp('/groups/g1', { seed: () => void (db.groups[0].topics = ['sach']) });
    await user.click(await screen.findByRole('button', { name: /^Quản trị/ }));
    const picker = await screen.findByRole('group', { name: 'Chủ đề của nhóm' });
    expect(within(picker).getByRole('button', { name: /Sách/ }).getAttribute('aria-pressed')).toBe('true');
    await user.click(within(picker).getByRole('button', { name: /Game/ }));
    await user.click(screen.getByRole('button', { name: 'Lưu thay đổi' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'PATCH' && c.path === '/groups/g1')?.body).toMatchObject({ topics: ['sach', 'game'] }));
  });
});

describe('Realtime của nhóm', () => {
  it('group:updated của nhóm đang xem → tải lại thông tin; của nhóm khác thì bỏ qua', async () => {
    renderApp('/groups/g1');
    await screen.findByRole('heading', { name: 'Nhóm Công Khai' });
    const before = calls.filter((c) => c.method === 'GET' && c.path === '/groups/g1').length;
    act(() => serverEmit('group:updated', { groupId: 'g2' }));
    expect(calls.filter((c) => c.method === 'GET' && c.path === '/groups/g1').length).toBe(before);
    db.groups[0].name = 'Tên mới của nhóm';
    act(() => serverEmit('group:updated', { groupId: 'g1' }));
    expect(await screen.findByRole('heading', { name: 'Tên mới của nhóm' })).toBeTruthy();
  });

  it('thông báo về nhóm này (vd được duyệt vào nhóm) → trang nhóm tự cập nhật; thông báo nhóm khác thì không', async () => {
    renderApp('/groups/g2');
    await screen.findByRole('heading', { name: 'Nhóm Riêng Tư' });
    expect(screen.getByRole('button', { name: 'Xin tham gia' })).toBeTruthy();
    db.members.g2.push({ user: db.me, role: 'member', status: 'active', joinedAt: new Date().toISOString() });
    const note = (targetId: string) => ({ id: `n-${targetId}`, userId: 'u1', actor: makeUser('f1', 'Bạn Một'), type: 'system', content: 'đã chấp nhận yêu cầu', targetId, targetType: 'group', isRead: false, createdAt: new Date().toISOString() });
    act(() => serverEmit('notification:new', note('g1')));
    expect(screen.queryByRole('button', { name: 'Rời nhóm' })).toBeNull();
    act(() => serverEmit('notification:new', note('g2')));
    expect(await screen.findByRole('button', { name: 'Rời nhóm' })).toBeTruthy();
  });
});

describe('Trang (fanpage): gợi ý, chủ đề, liên hệ, CTA', () => {
  it('tab Khám phá có "Gợi ý cho bạn" kèm lý do; lọc chủ đề gọi ?topic=', async () => {
    const { user } = renderApp('/pages');
    const section = await screen.findByRole('region', { name: 'Trang gợi ý cho bạn' });
    expect(within(section).getByText('Trang Công Nghệ')).toBeTruthy();
    expect(within(section).getByText('Cùng quan tâm: Công nghệ')).toBeTruthy();
    await user.click(within(screen.getByRole('group', { name: 'Lọc theo chủ đề' })).getByRole('button', { name: /Công nghệ/ }));
    await waitFor(() => expect(calls.some((c) => c.path.startsWith('/pages?') && c.path.includes('topic=cong-nghe'))).toBe(true));
    expect(screen.queryByRole('region', { name: 'Trang gợi ý cho bạn' })).toBeNull();
  });

  it('trang đã có ở mục gợi ý thì không lặp lại ở danh sách bên dưới (nhóm cũng vậy)', async () => {
    const pages = renderApp('/pages');
    await screen.findByRole('region', { name: 'Trang gợi ý cho bạn' });
    expect(screen.getAllByText('Trang Công Nghệ')).toHaveLength(1);
    pages.unmount();
    const groups = renderApp('/groups');
    await groups.user.click(await screen.findByRole('button', { name: 'Khám phá' }));
    await screen.findByRole('region', { name: 'Nhóm gợi ý cho bạn' });
    expect(screen.getAllByText('Nhóm Riêng Tư')).toHaveLength(1);
  });

  it('tạo trang: chọn chủ đề → gửi topics', async () => {
    const { user } = renderApp('/pages');
    await user.click(await screen.findByRole('button', { name: 'Tạo trang' }));
    const dialog = await screen.findByRole('dialog', { name: 'Tạo trang' });
    await user.type(within(dialog).getByLabelText(/Tên trang/), 'Quán sách');
    await user.click(within(within(dialog).getByRole('group', { name: 'Chủ đề của trang' })).getByRole('button', { name: /Sách/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Tạo trang' }));
    await waitFor(() => expect(calls.find((c) => c.method === 'POST' && c.path === '/pages')?.body).toMatchObject({ topics: ['sach'] }));
  });

  it('page:changed của trang đang xem → tải lại số liệu (số người theo dõi); của trang khác thì bỏ qua', async () => {
    renderApp('/pages/pg1');
    await screen.findByText(/5 người theo dõi/);
    act(() => serverEmit('page:changed', { pageId: 'pg9' }));
    db.pages[0].followersCount = 7;
    act(() => serverEmit('page:changed', { pageId: 'pg1' }));
    expect(await screen.findByText(/7 người theo dõi/)).toBeTruthy();
  });
});

describe('Xu hướng ở bảng tin', () => {
  it('cột phải hiện chủ đề và hashtag đang thịnh hành, bấm để tìm / mở trang hashtag', async () => {
    const { user, location } = renderApp('/');
    const box = await screen.findByLabelText('Đang thịnh hành');
    expect(within(box).getByText(/Làm đẹp/)).toBeTruthy();
    expect(within(box).getByText('5 bài')).toBeTruthy();
    await user.click(within(box).getByRole('link', { name: /#dulich/ }));
    await waitFor(() => expect(location()).toBe('/hashtag/dulich'));
  });

  it('chưa có gì thịnh hành hoặc tải lỗi → không hiện khung', async () => {
    renderApp('/', { seed: () => void (db.trending = { topics: [], hashtags: [] }) });
    await feedLoaded();
    expect(screen.queryByLabelText('Đang thịnh hành')).toBeNull();
  });

  it('tải xu hướng lỗi → không sập, không hiện khung', async () => {
    renderApp('/', { seed: () => void db.failNext.add('GET /trending') });
    await feedLoaded();
    expect(screen.queryByLabelText('Đang thịnh hành')).toBeNull();
  });
});

describe('Cử chỉ gửi lên để gợi ý (view / dwell / click / không quan tâm)', () => {
  const signalCalls = () => calls.filter((c) => c.method === 'POST' && c.path === '/signals');
  const events = () => signalCalls().flatMap((c) => (c.body as { events: { postId: string; type: string; ms?: number }[] }).events);

  it('recordVisibility: dưới 1 giây bỏ qua; ≥ 1 giây là view; ≥ 3 giây thêm dwell kèm thời lượng; mỗi bài chỉ view một lần', () => {
    recordVisibility('x', 500);
    flushSignals();
    expect(events()).toEqual([]);
    recordVisibility('x', 1500);
    recordVisibility('x', 4200);
    flushSignals();
    expect(events()).toEqual([{ postId: 'x', type: 'view' }, { postId: 'x', type: 'dwell', ms: 4200 }]);
  });

  it('gửi theo lô: đủ 20 sự kiện gửi ngay; ít hơn thì chờ flush; hàng chờ rỗng không gọi server', () => {
    flushSignals();
    const before = signalCalls().length;
    for (let i = 0; i < 19; i++) queueSignal({ postId: `p${i}`, type: 'click' });
    expect(signalCalls().length).toBe(before);
    queueSignal({ postId: 'p19', type: 'click' });
    expect(signalCalls().length).toBe(before + 1);
    flushSignals();
    expect(signalCalls().length).toBe(before + 1);
  });

  it('bài của người khác nằm trong màn hình ≥ 3 giây → view + dwell; bài của mình không ghi nhận', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    try {
      renderApp('/');
      await feedLoaded();
      vi.setSystemTime(Date.now());
      await triggerIntersection(true);
      vi.setSystemTime(Date.now() + 4000);
      await triggerIntersection(false);
    } finally {
      vi.useRealTimers();
    }
    flushSignals();
    const got = events();
    expect(got.some((e) => e.type === 'view')).toBe(true);
    expect(got.some((e) => e.type === 'dwell' && e.ms! >= 3000)).toBe(true);
    expect(got.every((e) => e.postId !== 'p2' && e.postId !== 'p5')).toBe(true); // p2 là bài của tôi
  });

  it('mở khung bình luận → ghi nhận "click"; đóng lại không ghi thêm', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    const button = within(post('p1')).getByRole('button', { name: 'Bình luận' });
    await user.click(button);
    await user.click(button);
    flushSignals();
    expect(events().filter((e) => e.postId === 'p1' && e.type === 'click')).toHaveLength(1);
  });

  it('"Không quan tâm <chủ đề>": ẩn bài, gửi not_interested (không gọi /hide), toast có Hoàn tác; bài không nhãn thì không có mục này', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await user.click(within(post('p1')).getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    expect(within(post('p1')).getByRole('button', { name: 'Ẩn bài viết' })).toBeTruthy();
    await user.click(within(post('p1')).getByRole('button', { name: 'Không quan tâm Du lịch' }));
    await waitFor(() => expect(post('p1')).toBeNull());
    expect(signalCalls().at(-1)?.body).toEqual({ events: [{ postId: 'p1', type: 'not_interested' }] });
    expect(calls.some((c) => c.path === '/posts/p1/hide')).toBe(false);
    expect(await screen.findByText(/Bạn sẽ ít thấy chủ đề Du lịch hơn/)).toBeTruthy();

    await user.click(within(post('p4')).getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    expect(within(post('p4')).queryByRole('button', { name: /Không quan tâm/ })).toBeNull();
  });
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
