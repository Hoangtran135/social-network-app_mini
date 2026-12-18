// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, post, screen, within, waitFor } from './harness';
import { db, calls, apiModule } from './fakeServer';
import type { Post } from '../../src/types';

// Trang xem một bài (/post/:id) với bài trong nhóm / bài của Trang:
// quản trị viên nhóm / trang mở bài từ liên kết hoặc thông báo vẫn thấy nút ghim, xoá như ở trang nhóm / trang.

beforeEach(() => installBrowserStubs());

const originalGet = apiModule.api.get;
afterEach(() => void (apiModule.api.get = originalGet));

const author = (id: string) => db.users.find((u) => u.id === id)!;
const basePost = (id: string, authorId: string, content: string) => ({
  id, author: author(authorId), content, privacy: 'public' as const, createdAt: new Date().toISOString(), reactions: [], commentsCount: 0, sharesCount: 0, isSaved: false, pinned: false,
});
/** Bài của bạn f1 trong nhóm (g1: tôi là chủ nhóm; g3: tôi là thành viên thường). */
const groupPost = (id: string, groupId: string) => (): void =>
  void db.posts.push({ ...basePost(id, 'f1', `Bài trong nhóm ${groupId}`), groupId, groupName: db.groups.find((g) => g.id === groupId)!.name, groupStatus: 'approved' } as Post);
/** Bài do f2 đăng cho Trang (pg2: tôi là chủ trang; pg1: tôi chỉ là người xem). */
const pagePost = (id: string, pageId: string) => (): void =>
  void db.posts.push({ ...basePost(id, 'f2', `Bài của trang ${pageId}`), pageId, pageName: db.pages.find((p) => p.id === pageId)!.name } as Post);

/** Mở trang xem bài, đợi thẻ bài hiện và đợi hỏi xong vai trò (nhóm / trang) rồi mở menu "…". */
const openMenu = async (path: string, seed: () => void, roleRequest: string) => {
  const { user } = renderApp(path, { seed });
  await waitFor(() => expect(post(path.split('/')[2])).toBeTruthy());
  await waitFor(() => expect(calls.some((c) => c.method === 'GET' && c.path === roleRequest)).toBe(true));
  const card = post(path.split('/')[2]);
  await user.click(within(card).getByRole('button', { name: 'Tuỳ chọn bài viết' }));
  return { user, card: within(card) };
};

describe('Trang xem một bài — bài trong nhóm', () => {
  it('chủ nhóm: có "Ghim vào đầu nhóm" và "Xoá khỏi nhóm"; xoá xong → trang báo không tìm thấy bài', async () => {
    const { user, card } = await openMenu('/post/gp1', groupPost('gp1', 'g1'), '/groups/g1');
    expect(await card.findByRole('button', { name: 'Ghim vào đầu nhóm' })).toBeTruthy();
    await user.click(card.getByRole('button', { name: 'Xoá khỏi nhóm' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Đồng ý' }));
    expect(await screen.findByText('Không tìm thấy bài viết')).toBeTruthy();
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/groups/g1/posts/gp1')).toBe(true);
  });

  it('thành viên thường: được "Báo cáo bài viết" cho quản trị viên nhóm, không có ghim / xoá', async () => {
    const { card } = await openMenu('/post/gp3', groupPost('gp3', 'g3'), '/groups/g3');
    expect(await card.findByRole('button', { name: 'Báo cáo bài viết' })).toBeTruthy();
    expect(card.queryByRole('button', { name: 'Ghim vào đầu nhóm' })).toBeNull();
    expect(card.queryByRole('button', { name: 'Xoá khỏi nhóm' })).toBeNull();
  });

  it('không tải được thông tin nhóm → coi như người xem thường (không có nút quản trị, trang vẫn hiện bài)', async () => {
    const { card } = await openMenu('/post/gp1', () => {
      groupPost('gp1', 'g1')();
      db.failNext.add('GET /groups/g1');
    }, '/groups/g1');
    expect(card.getByRole('button', { name: 'Sao chép liên kết' })).toBeTruthy();
    expect(card.queryByRole('button', { name: 'Xoá khỏi nhóm' })).toBeNull();
  });
});

describe('Trang xem một bài — bài của Trang', () => {
  it('chủ trang: có "Ghim vào đầu trang" và "Xoá khỏi trang"', async () => {
    const { card } = await openMenu('/post/pp2', pagePost('pp2', 'pg2'), '/pages/pg2');
    expect(await card.findByRole('button', { name: 'Ghim vào đầu trang' })).toBeTruthy();
    expect(card.getByRole('button', { name: 'Xoá khỏi trang' })).toBeTruthy();
  });

  it('người xem thường: không có ghim / xoá bài của trang', async () => {
    const { card } = await openMenu('/post/pp1', pagePost('pp1', 'pg1'), '/pages/pg1');
    expect(card.getByRole('button', { name: 'Sao chép liên kết' })).toBeTruthy();
    expect(card.queryByRole('button', { name: 'Xoá khỏi trang' })).toBeNull();
  });

  it('không tải được thông tin Trang → không có nút quản trị', async () => {
    const { card } = await openMenu('/post/pp2', () => {
      pagePost('pp2', 'pg2')();
      db.failNext.add('GET /pages/pg2');
    }, '/pages/pg2');
    expect(card.getByRole('button', { name: 'Sao chép liên kết' })).toBeTruthy();
    expect(card.queryByRole('button', { name: 'Xoá khỏi trang' })).toBeNull();
  });
});

describe('Trang xem một bài — rời trang khi vai trò chưa tải xong', () => {
  it.each([
    ['nhóm', '/post/gp1', groupPost('gp1', 'g1'), '/groups/g1'],
    ['Trang', '/post/pp2', pagePost('pp2', 'pg2'), '/pages/pg2'],
  ])('bài của %s: kết quả về muộn sau khi rời trang thì bị bỏ qua, không lỗi', async (_label, path, seed, roleRequest) => {
    // Giữ request hỏi vai trò lại, chỉ trả lời khi test cho phép
    let answer: (() => void) | undefined;
    apiModule.api.get = ((p: string) =>
      p === roleRequest ? new Promise((resolve) => (answer = () => resolve(originalGet(p)))) : originalGet(p)) as typeof apiModule.api.get;
    const { unmount } = renderApp(path, { seed });
    await waitFor(() => expect(post(path.split('/')[2])).toBeTruthy());
    await waitFor(() => expect(answer).toBeDefined());
    unmount(); // rời trang trước khi server trả lời
    answer!();
    await new Promise((resolve) => setTimeout(resolve, 0)); // để kết quả muộn kịp chạy tới .then
    expect(screen.queryByText('Không tìm thấy bài viết')).toBeNull();
  });
});

describe('Trang xem một bài — tiêu đề và nút "Quay lại"', () => {
  it.each([
    ['bài thường → tên tác giả', '/post/p1', () => {}, () => 'Bài viết của Bạn Một'],
    ['bài trong nhóm → tên nhóm', '/post/gp1', groupPost('gp1', 'g1'), () => `Bài viết trong nhóm ${db.groups.find((g) => g.id === 'g1')!.name}`],
    ['bài của Trang → tên Trang', '/post/pp1', pagePost('pp1', 'pg1'), () => `Bài viết của ${db.pages.find((p) => p.id === 'pg1')!.name}`],
  ])('tiêu đề trang (h1): %s', async (_label, path, seed, title) => {
    renderApp(path, { seed });
    expect((await screen.findByRole('heading', { level: 1 })).textContent).toBe(title());
  });

  it('mở thẳng từ liên kết (không có trang trước trong ứng dụng) → "Quay lại" về bảng tin', async () => {
    const { user, location } = renderApp('/post/p1');
    await user.click(await screen.findByRole('button', { name: 'Quay lại' }));
    expect(location()).toBe('/');
  });

  it('đi từ trang Thông báo tới → "Quay lại" trở về đúng trang Thông báo', async () => {
    const { user, location } = renderApp('/notifications');
    await user.click(await screen.findByText(/đã thả cảm xúc về bài viết của bạn/));
    await waitFor(() => expect(location()).toBe('/post/p2'));
    window.history.replaceState({ idx: 1 }, ''); // trình duyệt thật: react-router ghi số thứ tự trang vào history.state.idx (> 0 = có trang trước)
    await user.click(await screen.findByRole('button', { name: 'Quay lại' }));
    await waitFor(() => expect(location()).toBe('/notifications'));
    window.history.replaceState(null, '');
  });

  it('bài không tồn tại: chỉ có màn hình lỗi, không có tiêu đề / nút quay lại', async () => {
    renderApp('/post/khong-co');
    expect(await screen.findByText('Không tìm thấy bài viết')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Quay lại' })).toBeNull();
  });
});
