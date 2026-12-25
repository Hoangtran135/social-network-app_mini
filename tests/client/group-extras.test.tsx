// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, screen, waitFor, within, fireEvent } from './harness';
import { db, calls } from './fakeServer';
import type { GroupMember, Post } from '../../src/types';

// Giao diện các chức năng thêm của nhóm: mời bạn bè (hộp thoại + lời mời ở trang Nhóm và trang nhóm), bị cấm,
// cấm / bỏ cấm thành viên, tab Ảnh, lọc bài theo hashtag, thống kê (tab Quản trị) và nút Chat nhóm.
// Dữ liệu mặc định (fakeServer.seedGroups): g1 công khai (tôi = chủ nhóm, f2 = quản trị viên, f1 = thành viên);
// g2 riêng tư (f1 = chủ, tôi chưa tham gia); g3 công khai (f1 = chủ, tôi = thành viên thường, f2 chưa vào).

beforeEach(() => installBrowserStubs());

type Ctx = ReturnType<typeof renderApp>['user'];
const confirmDialog = async (user: Ctx) => user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Đồng ý' }));
const userById = (id: string) => db.users.find((u) => u.id === id)!;

/** Đặt trạng thái của tôi trong một nhóm trước khi ứng dụng tải. */
const myStatusIn = (groupId: string, status: GroupMember['status'], invitedBy?: string) => () => {
  db.members[groupId] = db.members[groupId].filter((m) => m.user.id !== 'u1');
  db.members[groupId].push({
    user: db.me,
    role: 'member',
    status,
    invitedBy: invitedBy ? userById(invitedBy) : undefined,
    joinedAt: new Date().toISOString(),
  });
};

function groupPost(id: string, content: string, extra: Partial<Post> = {}): Post {
  return {
    id,
    author: userById('f1'),
    content,
    privacy: 'only_me',
    createdAt: new Date().toISOString(),
    reactions: [],
    commentsCount: 0,
    sharesCount: 0,
    groupId: 'g1',
    groupName: 'Nhóm Công Khai',
    groupStatus: 'approved',
    ...extra,
  };
}

describe('Mời bạn bè vào nhóm', () => {
  it('thành viên bấm "Mời" → chọn bạn → gửi lời mời; tìm theo tên; người đã ở nhóm thì báo không mời thêm', async () => {
    const { user } = renderApp('/groups/g3');
    await user.click(await screen.findByRole('button', { name: 'Mời' }));
    const dialog = screen.getByRole('dialog', { name: 'Mời bạn bè vào nhóm' });
    const send = within(dialog).getByRole('button', { name: 'Gửi lời mời' }) as HTMLButtonElement;
    expect(send.disabled).toBe(true);

    await user.type(within(dialog).getByLabelText('Tìm bạn bè theo tên'), 'không ai');
    expect(within(dialog).getByText('Không tìm thấy bạn nào.')).toBeTruthy();
    await user.clear(within(dialog).getByLabelText('Tìm bạn bè theo tên'));
    await user.type(within(dialog).getByLabelText('Tìm bạn bè theo tên'), 'hai');
    await user.click(within(dialog).getByRole('button', { name: /Bạn Hai/ }));
    expect(within(dialog).getByRole('button', { name: /Bạn Hai/ }).getAttribute('aria-pressed')).toBe('true');
    // Bấm lại thì bỏ chọn, bấm lần nữa chọn lại
    await user.click(within(dialog).getByRole('button', { name: /Bạn Hai/ }));
    expect(within(dialog).getByRole('button', { name: /Bạn Hai/ }).getAttribute('aria-pressed')).toBe('false');
    await user.click(within(dialog).getByRole('button', { name: /Bạn Hai/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Gửi lời mời (1)' }));

    expect(await screen.findByText('Đã gửi lời mời tới 1 người.')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Mời bạn bè vào nhóm' })).toBeNull();
    expect(calls.find((c) => c.method === 'POST' && c.path === '/groups/g3/invites')?.body).toEqual({ userIds: ['f2'] });

    // Mời lại người đã được mời → server không mời thêm ai
    await user.click(screen.getByRole('button', { name: 'Mời' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Bạn Hai/ }));
    await user.click(screen.getByRole('button', { name: 'Gửi lời mời (1)' }));
    expect(await screen.findByText('Những người này không cần mời nữa (đã tham gia, đã theo dõi hoặc vừa được mời).')).toBeTruthy();
  });

  it('gửi lỗi thì báo lỗi và giữ hộp thoại; đóng bằng nút Đóng', async () => {
    const { user } = renderApp('/groups/g3');
    await user.click(await screen.findByRole('button', { name: 'Mời' }));
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: /Bạn Hai/ }));
    db.failNext.add('POST /groups/g3/invites');
    await user.click(screen.getByRole('button', { name: 'Gửi lời mời (1)' }));
    expect(await screen.findByText('Lỗi máy chủ giả lập')).toBeTruthy();
    expect(screen.getByRole('dialog', { name: 'Mời bạn bè vào nhóm' })).toBeTruthy();
    await user.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('chưa có bạn bè nào thì hộp thoại báo không có ai để mời', async () => {
    const { user } = renderApp('/groups/g3', { seed: () => void (db.friends = []) });
    await user.click(await screen.findByRole('button', { name: 'Mời' }));
    expect(screen.getByText('Bạn chưa có bạn bè nào để mời.')).toBeTruthy();
  });

  it('người chưa tham gia không thấy nút Mời và Chat nhóm', async () => {
    renderApp('/groups/g2');
    await screen.findByRole('heading', { name: 'Nhóm Riêng Tư' });
    expect(screen.queryByRole('button', { name: 'Mời' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Chat nhóm' })).toBeNull();
  });
});

describe('Lời mời vào nhóm', () => {
  it('trang Nhóm hiện mục lời mời; Tham gia → vào nhóm, mục lời mời biến mất', async () => {
    const { user } = renderApp('/groups', { seed: myStatusIn('g2', 'invited', 'f1') });
    const section = await screen.findByRole('region', { name: 'Lời mời vào nhóm' });
    expect(section.textContent).toContain('Lời mời vào nhóm (1)');
    expect(section.textContent).toContain('Bạn Một đã mời bạn');
    await user.click(within(section).getByRole('button', { name: 'Tham gia' }));
    expect(await screen.findByText('Bạn đã tham gia nhóm Nhóm Riêng Tư.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Lời mời vào nhóm' })).toBeNull());
    // Danh sách "Nhóm của tôi" được tải lại và có nhóm vừa vào
    expect(await screen.findByText('Nhóm Riêng Tư')).toBeTruthy();
  });

  it('Từ chối lời mời ở trang Nhóm; lời mời không rõ người mời ghi "Bạn được mời"', async () => {
    const { user } = renderApp('/groups', { seed: myStatusIn('g2', 'invited') });
    const section = await screen.findByRole('region', { name: 'Lời mời vào nhóm' });
    expect(section.textContent).toContain('Bạn được mời');
    await user.click(within(section).getByRole('button', { name: 'Từ chối' }));
    expect(await screen.findByText('Đã từ chối lời mời.')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('region', { name: 'Lời mời vào nhóm' })).toBeNull());
    expect(db.members.g2.some((m) => m.user.id === 'u1')).toBe(false);
  });

  it('tải lời mời lỗi thì chỉ ẩn mục lời mời', async () => {
    renderApp('/groups', { seed: () => db.failNext.add('GET /groups/invites') });
    await screen.findByText('Nhóm Công Khai');
    expect(screen.queryByRole('region', { name: 'Lời mời vào nhóm' })).toBeNull();
  });

  it('tham gia lỗi thì báo lỗi, lời mời vẫn còn', async () => {
    const { user } = renderApp('/groups', { seed: myStatusIn('g2', 'invited', 'f1') });
    const section = await screen.findByRole('region', { name: 'Lời mời vào nhóm' });
    db.failNext.add('POST /groups/g2/invites/accept');
    await user.click(within(section).getByRole('button', { name: 'Tham gia' }));
    expect(await screen.findByText('Lỗi máy chủ giả lập')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Lời mời vào nhóm' })).toBeTruthy();
  });

  it('thẻ nhóm ở tab Khám phá ghi "Bạn được mời tham gia nhóm này"', async () => {
    const { user } = renderApp('/groups', { seed: myStatusIn('g2', 'invited', 'f1') });
    await user.click(await screen.findByRole('button', { name: 'Khám phá' }));
    const card = (await screen.findAllByText('Nhóm Riêng Tư')).map((el) => el.closest('a')!).find((a) => a.textContent?.includes('Bạn được mời tham gia'));
    expect(card).toBeTruthy();
  });

  it('trang nhóm khi được mời: lời nhắn + "Chấp nhận lời mời" → thành thành viên (có nút Rời nhóm)', async () => {
    const { user } = renderApp('/groups/g2', { seed: myStatusIn('g2', 'invited', 'f1') });
    expect(await screen.findByText(/Bạn được mời tham gia nhóm này/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Chấp nhận lời mời' }));
    expect(await screen.findByRole('button', { name: 'Rời nhóm' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mời' })).toBeTruthy();
  });

  it('trang nhóm khi được mời: "Từ chối" → quay về nút "Xin tham gia"', async () => {
    const { user } = renderApp('/groups/g2', { seed: myStatusIn('g2', 'invited', 'f1') });
    await user.click(await screen.findByRole('button', { name: 'Từ chối' }));
    expect(await screen.findByRole('button', { name: 'Xin tham gia' })).toBeTruthy();
  });
});

describe('Cấm thành viên', () => {
  it('bị cấm: trang nhóm báo bị cấm, không có nút xin tham gia', async () => {
    renderApp('/groups/g2', { seed: myStatusIn('g2', 'banned') });
    expect(await screen.findByText('Bạn đã bị quản trị viên cấm tham gia nhóm này.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Xin tham gia' })).toBeNull();
  });

  it('nhóm mình bị cấm không hiện ở tab Khám phá', async () => {
    const { user } = renderApp('/groups', { seed: myStatusIn('g2', 'banned') });
    await user.click(await screen.findByRole('button', { name: 'Khám phá' }));
    await waitFor(() => expect(calls.some((c) => c.path.startsWith('/groups?scope=discover'))).toBe(true));
    expect(screen.queryByText('Nhóm Riêng Tư')).toBeNull();
  });

  it('chủ nhóm cấm thành viên ở tab Thành viên; tab Quản trị có danh sách người bị cấm và nút Bỏ cấm', async () => {
    const { user } = renderApp('/groups/g1');
    await user.click(await screen.findByRole('button', { name: 'Thành viên' }));
    await user.click(await screen.findByRole('button', { name: 'Quản lý Bạn Một' }));
    await user.click(screen.getByRole('button', { name: 'Cấm khỏi nhóm' }));
    await confirmDialog(user);
    expect(await screen.findByText('Đã cấm Bạn Một khỏi nhóm.')).toBeTruthy();
    expect(db.members.g1.find((m) => m.user.id === 'f1')?.status).toBe('banned');

    await user.click(screen.getByRole('button', { name: /Quản trị/ }));
    const banned = (await screen.findByText('Người bị cấm')).closest('section')!;
    await within(banned).findByText('Bạn Một');
    await user.click(within(banned).getByRole('button', { name: 'Bỏ cấm' }));
    expect(await screen.findByText('Đã bỏ cấm Bạn Một.')).toBeTruthy();
    expect(await within(banned).findByText(/Chưa cấm ai/)).toBeTruthy();
  });

  it('không có nút cấm với quản trị viên; tải danh sách cấm lỗi thì có nút Thử lại', async () => {
    const { user } = renderApp('/groups/g1', { seed: () => db.failNext.add('GET /groups/g1/bans') });
    await user.click(await screen.findByRole('button', { name: 'Thành viên' }));
    await user.click(await screen.findByRole('button', { name: 'Quản lý Bạn Hai' }));
    expect(screen.queryByRole('button', { name: 'Cấm khỏi nhóm' })).toBeNull();

    await user.click(screen.getByRole('button', { name: /Quản trị/ }));
    expect(await screen.findByText('Không tải được danh sách người bị cấm')).toBeTruthy();
    const section = screen.getByText('Không tải được danh sách người bị cấm').closest('section')!;
    await user.click(within(section).getByRole('button', { name: /Thử lại/ }));
    expect(await within(section).findByText(/Chưa cấm ai/)).toBeTruthy();
  });

  it('huỷ hộp thoại xác nhận thì không cấm', async () => {
    const { user } = renderApp('/groups/g1');
    await user.click(await screen.findByRole('button', { name: 'Thành viên' }));
    await user.click(await screen.findByRole('button', { name: 'Quản lý Bạn Một' }));
    await user.click(screen.getByRole('button', { name: 'Cấm khỏi nhóm' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Huỷ' }));
    expect(calls.some((c) => c.path === '/groups/g1/bans/f1')).toBe(false);
  });
});

describe('Tab Ảnh', () => {
  it('lưới ảnh trong các bài của nhóm, bấm ảnh mở bài viết', async () => {
    const seed = () => void db.posts.push(groupPost('gp1', 'Ảnh đi chơi', { images: ['/img/a.jpg', '/img/b.jpg'] }));
    const { user, location } = renderApp('/groups/g1', { seed });
    await user.click(await screen.findByRole('button', { name: 'Ảnh' }));
    const links = await screen.findAllByRole('link', { name: /Xem bài viết có ảnh/ });
    expect(links).toHaveLength(2);
    await user.click(links[1]);
    expect(location()).toBe('/post/gp1');
  });

  it('tải ảnh lỗi thì Thử lại; nhóm chưa có ảnh thì báo trống', async () => {
    const { user } = renderApp('/groups/g1', { seed: () => db.failNext.add('GET /groups/g1/photos') });
    await user.click(await screen.findByRole('button', { name: 'Ảnh' }));
    expect(await screen.findByText('Không tải được ảnh của nhóm')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: /Thử lại/ }));
    expect(await screen.findByText('Nhóm chưa có ảnh nào')).toBeTruthy();
  });

  it('nhóm riêng tư chưa tham gia: tab Ảnh bị khoá, không gọi API', async () => {
    const { user } = renderApp('/groups/g2');
    await user.click(await screen.findByRole('button', { name: 'Ảnh' }));
    expect(await screen.findByText('Hãy tham gia nhóm để xem ảnh của các thành viên.')).toBeTruthy();
    expect(calls.some((c) => c.path === '/groups/g2/photos')).toBe(false);
  });
});

describe('Lọc bài theo hashtag', () => {
  const seed = () =>
    void db.posts.push(
      groupPost('gp1', 'Đi biển #dulich', { hashtags: ['dulich'] }),
      groupPost('gp2', 'Ăn phở #anuong #dulich', { hashtags: ['anuong', 'dulich'] }),
      groupPost('gp3', 'Bài thường')
    );

  it('hiện các hashtag hay dùng; bấm một hashtag chỉ còn bài có hashtag đó; bấm lại / "Tất cả" thì bỏ lọc', async () => {
    const { user } = renderApp('/groups/g1', { seed });
    const bar = await screen.findByRole('group', { name: 'Lọc bài theo hashtag' });
    expect(within(bar).getByRole('button', { name: '#dulich · 2' })).toBeTruthy();
    await screen.findByText('Bài thường');

    await user.click(within(bar).getByRole('button', { name: '#anuong · 1' }));
    await waitFor(() => expect(screen.queryByText('Bài thường')).toBeNull());
    expect(screen.queryByText('Đi biển #dulich')).toBeNull();
    expect(calls.some((c) => c.path.startsWith('/groups/g1/posts?hashtag=anuong'))).toBe(true);

    await user.click(within(bar).getByRole('button', { name: '#anuong · 1' }));
    expect(await screen.findByText('Bài thường')).toBeTruthy();

    await user.click(within(bar).getByRole('button', { name: '#dulich · 2' }));
    await waitFor(() => expect(screen.queryByText('Bài thường')).toBeNull());
    await user.click(within(bar).getByRole('button', { name: 'Tất cả' }));
    expect(await screen.findByText('Bài thường')).toBeTruthy();
  });

  it('nhóm chưa có hashtag hoặc tải lỗi thì không hiện hàng lọc', async () => {
    renderApp('/groups/g1', { seed: () => db.failNext.add('GET /groups/g1/hashtags') });
    await screen.findByRole('heading', { name: 'Nhóm Công Khai' });
    await waitFor(() => expect(calls.some((c) => c.path === '/groups/g1/hashtags')).toBe(true));
    expect(screen.queryByRole('group', { name: 'Lọc bài theo hashtag' })).toBeNull();
  });
});

describe('Thống kê nhóm', () => {
  it('tab Quản trị có ô số tổng, 3 biểu đồ 14 ngày (rê chuột xem số của ngày) và người đóng góp nhiều nhất', async () => {
    const { user } = renderApp('/groups/g1');
    await user.click(await screen.findByRole('button', { name: /Quản trị/ }));
    const section = (await screen.findByText('Thống kê 14 ngày qua')).closest('section')!;
    await within(section).findByText('Đóng góp nhiều nhất');
    expect(section.textContent).toContain('Thành viên mới');
    expect(section.textContent).toContain('3 bài');
    expect(within(section).getAllByRole('table')).toHaveLength(3);

    const chart = within(section).getByText('Bài viết', { selector: 'span' }).closest('figure')!;
    expect(chart.textContent).toContain('Tổng 5');
    const bars = chart.querySelectorAll('[aria-hidden="true"] > div');
    fireEvent.mouseEnter(bars[4]);
    expect(chart.textContent).toContain('17/12: 2');
    fireEvent.mouseLeave(bars[4]);
    expect(chart.textContent).toContain('Tổng 5');
  });

  it('tải thống kê lỗi thì có nút Thử lại', async () => {
    const { user } = renderApp('/groups/g1', { seed: () => db.failNext.add('GET /groups/g1/stats') });
    await user.click(await screen.findByRole('button', { name: /Quản trị/ }));
    expect(await screen.findByText('Không tải được thống kê')).toBeTruthy();
    const section = screen.getByText('Không tải được thống kê').closest('section')!;
    await user.click(within(section).getByRole('button', { name: /Thử lại/ }));
    expect(await within(section).findByText('Đóng góp nhiều nhất')).toBeTruthy();
  });
});

describe('Chat nhóm', () => {
  it('bấm "Chat nhóm" mở cửa sổ chat chung của nhóm; bấm lần nữa dùng lại cuộc trò chuyện đó', async () => {
    const { user } = renderApp('/groups/g1');
    await user.click(await screen.findByRole('button', { name: 'Chat nhóm' }));
    expect(await screen.findByPlaceholderText('Nhập tin nhắn...')).toBeTruthy();
    expect(db.conversations.filter((c) => c.groupId === 'g1')).toHaveLength(1);
    await user.click(screen.getByRole('button', { name: 'Chat nhóm' }));
    expect(db.conversations.filter((c) => c.groupId === 'g1')).toHaveLength(1);
  });

  it('mở lỗi thì báo lỗi', async () => {
    const { user } = renderApp('/groups/g1');
    db.failNext.add('POST /groups/g1/chat');
    await user.click(await screen.findByRole('button', { name: 'Chat nhóm' }));
    expect(await screen.findByText('Lỗi máy chủ giả lập')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Nhập tin nhắn...')).toBeNull();
  });
});
