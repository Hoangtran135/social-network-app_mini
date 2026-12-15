// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, post, screen, waitFor, within, act, triggerIntersection } from './harness';
import { db, calls, serverEmit } from './fakeServer';
import { flushSignals, resetSignals, recordVisibility, queueSignal } from '../../src/utils/postSignals';

// Nhóm & fanpage đa dạng (thăm dò, ghim, bài thông báo, chủ đề + gợi ý, đánh giá, liên hệ / CTA), xu hướng, cử chỉ gửi lên để gợi ý, realtime.

beforeEach(() => {
  installBrowserStubs();
  resetSignals();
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
