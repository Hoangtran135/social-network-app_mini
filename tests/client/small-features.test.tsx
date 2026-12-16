// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, post, screen, act, within, waitFor } from './harness';
import { db } from './fakeServer';
import { greetingFor, givenName } from '../../src/utils/greeting';
import { LONG_POST_CHARS } from '../../src/components/post/PostContent';
import { clearPostDraft, loadPostDraft, savePostDraft } from '../../src/utils/postDraft';
import { titleForPath } from '../../src/utils/pageTitle';

// Các tính năng nhỏ: "Xem thêm / Thu gọn" cho bài dài, lời chào đầu bảng tin, nút "Lên đầu trang", bản nháp bài viết.

beforeEach(() => installBrowserStubs());

/** Đợi thẻ bài viết xuất hiện. */
const waitForPost = async (id: string) => {
  await waitFor(() => expect(post(id)).toBeTruthy());
  return post(id);
};

/** Thêm một bài của bạn f1 với nội dung cho trước (chạy trước khi app tải dữ liệu). */
const addPostWithText = (id: string, content: string) => () => {
  const author = db.users.find((u) => u.id === 'f1')!;
  db.posts.push({ id, author, content, privacy: 'public', createdAt: new Date().toISOString(), reactions: [], commentsCount: 0, sharesCount: 0, isSaved: false, pinned: false });
};

describe('Bài dài: "Xem thêm" / "Thu gọn"', () => {
  const longText = 'Mở đầu bài viết. ' + 'a'.repeat(LONG_POST_CHARS) + ' ĐOẠN CUỐI';

  it('bài dài chỉ hiện phần đầu; bấm "Xem thêm" hiện hết, bấm "Thu gọn" thu lại', async () => {
    const { user } = renderApp('/', { seed: addPostWithText('long1', longText) });
    await feedLoaded();
    const card = post('long1');
    expect(card.textContent).toContain('Mở đầu bài viết.');
    expect(card.textContent).not.toContain('ĐOẠN CUỐI');

    const more = within(card).getByRole('button', { name: 'Xem thêm' });
    expect(more.getAttribute('aria-expanded')).toBe('false');
    await user.click(more);
    expect(card.textContent).toContain('ĐOẠN CUỐI');

    const less = within(card).getByRole('button', { name: 'Thu gọn' });
    expect(less.getAttribute('aria-expanded')).toBe('true');
    await user.click(less);
    expect(card.textContent).not.toContain('ĐOẠN CUỐI');
  });

  it('bài ngắn hiện đủ, không có nút "Xem thêm"', async () => {
    renderApp('/', { seed: addPostWithText('short1', 'Bài ngắn thôi') });
    await feedLoaded();
    expect(within(post('short1')).queryByRole('button', { name: 'Xem thêm' })).toBeNull();
  });
});

describe('Lời chào đầu bảng tin', () => {
  it('greetingFor: chọn lời chào theo giờ', () => {
    const at = (hour: number) => new Date(2026, 0, 1, hour, 30);
    expect(greetingFor(at(5))).toBe('Chào buổi sáng');
    expect(greetingFor(at(10))).toBe('Chào buổi sáng');
    expect(greetingFor(at(11))).toBe('Chào buổi trưa');
    expect(greetingFor(at(12))).toBe('Chào buổi trưa');
    expect(greetingFor(at(13))).toBe('Chào buổi chiều');
    expect(greetingFor(at(17))).toBe('Chào buổi chiều');
    expect(greetingFor(at(18))).toBe('Chào buổi tối');
    expect(greetingFor(at(2))).toBe('Chào buổi tối');
  });

  it('givenName: lấy chữ cuối của họ tên, bỏ khoảng trắng thừa', () => {
    expect(givenName('Trần Xuân Hoàng')).toBe('Hoàng');
    expect(givenName('  Lan  ')).toBe('Lan');
  });

  it('bảng tin chào người dùng bằng tên gọi', async () => {
    renderApp('/');
    await feedLoaded();
    const heading = screen.getByRole('heading', { level: 1 });
    expect(heading.textContent).toContain(greetingFor());
    expect(heading.textContent).toContain('Hoàng');
  });
});

describe('Nút "Lên đầu trang"', () => {
  /** Giả lập người dùng cuộn tới vị trí y. */
  const scrollTo = (y: number) =>
    act(() => {
      Object.defineProperty(window, 'scrollY', { value: y, configurable: true });
      window.dispatchEvent(new Event('scroll'));
    });

  it('ẩn khi ở đầu trang; cuộn xuống sâu thì hiện; bấm thì cuộn lên đầu', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    expect(screen.queryByRole('button', { name: 'Lên đầu trang' })).toBeNull();

    scrollTo(1000);
    await user.click(screen.getByRole('button', { name: 'Lên đầu trang' }));
    expect(window.scrollTo).toHaveBeenCalledWith({ top: 0, behavior: 'smooth' });

    scrollTo(0);
    expect(screen.queryByRole('button', { name: 'Lên đầu trang' })).toBeNull();
  });
});

describe('Bản nháp bài viết', () => {
  it('postDraft: lưu / đọc / xoá; nội dung trống hoặc dữ liệu lạ thì coi như không có nháp', () => {
    savePostDraft('u1', 'đang viết');
    expect(loadPostDraft('u1')).toBe('đang viết');
    expect(loadPostDraft('u2')).toBe(''); // tài khoản khác không thấy
    savePostDraft('u1', '   ');
    expect(loadPostDraft('u1')).toBe('');
    savePostDraft('u1', 'lần nữa');
    clearPostDraft('u1');
    expect(loadPostDraft('u1')).toBe('');
    localStorage.setItem('postDraft:u1', '123');
    expect(loadPostDraft('u1')).toBe('');
  });

  /** Mở hộp thoại "Tạo bài viết mới" từ bảng tin. */
  const openComposer = async (user: ReturnType<typeof renderApp>['user']) => {
    await user.click(screen.getByText('Trần Xuân Hoàng ơi, bạn đang nghĩ gì thế?'));
    return screen.getByRole('dialog', { name: 'Đăng bài' });
  };

  it('gõ dở rồi đóng → mở lại vẫn còn chữ, có dòng báo khôi phục; đăng xong thì bản nháp bị xoá', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    let dialog = await openComposer(user);
    expect(within(dialog).queryByText(/Đã khôi phục bản nháp/)).toBeNull();
    await user.type(within(dialog).getByRole('textbox'), 'Viết dở dang');
    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));

    dialog = await openComposer(user);
    expect((within(dialog).getByRole('textbox') as HTMLTextAreaElement).value).toBe('Viết dở dang');
    expect(within(dialog).getByText(/Đã khôi phục bản nháp/)).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: 'Đăng bài viết' }));
    expect(await screen.findByText('Viết dở dang')).toBeTruthy();
    expect(loadPostDraft('u1')).toBe('');
  });

  it('"Bỏ bản nháp" → ô nhập trống, bản nháp bị xoá', async () => {
    savePostDraft('u1', 'Nháp cũ');
    const { user } = renderApp('/');
    await feedLoaded();
    const dialog = await openComposer(user);
    await user.click(within(dialog).getByRole('button', { name: 'Bỏ bản nháp' }));
    expect((within(dialog).getByRole('textbox') as HTMLTextAreaElement).value).toBe('');
    expect(within(dialog).queryByText(/Đã khôi phục bản nháp/)).toBeNull();
    expect(loadPostDraft('u1')).toBe('');
  });

  it('đăng vào nhóm không dùng bản nháp (không khôi phục, không ghi đè)', async () => {
    savePostDraft('u1', 'Nháp trên tường');
    const { user } = renderApp('/groups/g1');
    await user.click(await screen.findByRole('button', { name: /Viết gì đó cho nhóm Nhóm Công Khai/ }));
    const dialog = await screen.findByRole('dialog', { name: 'Đăng bài' });
    const textbox = within(dialog).getByRole('textbox') as HTMLTextAreaElement;
    expect(textbox.value).toBe('');
    await user.type(textbox, 'Bài trong nhóm');
    expect(loadPostDraft('u1')).toBe('Nháp trên tường');
  });
});

describe('Trang xem một bài (/post/:id)', () => {
  it('khung bình luận mở sẵn', async () => {
    renderApp('/post/p2');
    expect(await within(await waitForPost('p2')).findByText('Bình luận đầu tiên')).toBeTruthy();
    expect(within(post('p2')).getByRole('button', { name: 'Bình luận' }).getAttribute('aria-expanded')).toBe('true');
  });

  it('trên bảng tin thì khung bình luận vẫn đóng như cũ', async () => {
    renderApp('/');
    await feedLoaded();
    expect(within(post('p2')).getByRole('button', { name: 'Bình luận' }).getAttribute('aria-expanded')).toBe('false');
  });
});

describe('Tiêu đề tab trình duyệt theo trang', () => {
  it('đường dẫn cố định, đường dẫn có tham số và đường dẫn lạ', () => {
    expect(titleForPath('/')).toBe('Bảng tin · SocialNet');
    expect(titleForPath('/admin/reports')).toBe('Quản trị · Báo cáo · SocialNet');
    expect(titleForPath('/profile/u2')).toBe('Trang cá nhân · SocialNet');
    expect(titleForPath('/groups/g1')).toBe('Nhóm · SocialNet');
    expect(titleForPath('/khong-co')).toBe('SocialNet');
  });

  it('chuyển trang thì tiêu đề đổi theo', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    expect(document.title).toBe('Bảng tin · SocialNet');
    await user.click(screen.getAllByRole('link', { name: /Bạn bè & Lời mời/ })[0]);
    await waitFor(() => expect(document.title).toBe('Bạn bè · SocialNet'));
  });
});
