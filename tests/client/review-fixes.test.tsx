// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, post, screen, waitFor, within, act } from './harness';
import { db, calls, serverEmit, makeUser, apiModule, socketStats } from './fakeServer';
import type { Message, Post, Story } from '../../src/types';

// Test giao diện cho các lỗi tìm thấy khi rà soát toàn bộ dự án (phần server: tests/server/review-fixes.test.ts).

const originalGet = apiModule.api.get;
const originalPost = apiModule.api.post;
beforeEach(() => installBrowserStubs());
afterEach(() => {
  apiModule.api.get = originalGet;
  apiModule.api.post = originalPost;
});

const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString();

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

/** Nhiều bài của một người, bài số 0 mới nhất. */
const manyPosts = (count: number, authorId: string, label: string, extra: Partial<Post> = {}) =>
  Array.from({ length: count }, (_, i) => makePost(`${label}${i}`, authorId, `${label} số ${i}.`, 1000 + i, extra));

const main = () => screen.getByRole('main');
const articles = () => [...document.querySelectorAll('article')].map((a) => a.id.replace('post-', ''));
const countCalls = (method: string, path: string) => calls.filter((c) => c.method === method && c.path === path).length;
const moreButton = () => screen.findByRole('button', { name: 'Xem thêm bài viết' });
const phoneScreen = () => vi.stubGlobal('matchMedia', () => ({ matches: false, addEventListener() {}, removeEventListener() {} }));

const message = (over: Partial<Message> = {}): Message => ({
  id: 'in1',
  conversationId: 'cv1',
  kind: 'text',
  senderId: 'f1',
  senderName: 'Bạn Một',
  senderAvatar: '',
  content: 'Tin mới',
  createdAt: new Date().toISOString(),
  isRead: false,
  ...over,
});

const openChat = async (seed?: () => void) => {
  const ctx = renderApp('/', { seed });
  await feedLoaded();
  await ctx.user.click(screen.getByRole('button', { name: 'Tin nhắn' }));
  await ctx.user.click(await screen.findByText(/Chào bạn/));
  const input = (await screen.findByPlaceholderText('Nhập tin nhắn...')) as HTMLInputElement;
  return { ...ctx, input };
};

describe('Trang cá nhân tải bài của chính người đó, không phụ thuộc bảng tin', () => {
  it('có hơn 20 bài → hiện tổng số bài, "Xem thêm" tải nốt; ảnh ở bài cũ cũng xem được', async () => {
    const { user } = renderApp('/profile/f2', {
      seed: () => void db.posts.push(...manyPosts(24, 'f2', 'Bài cũ'), makePost('anh', 'f2', 'Bài có ảnh', 5000, { images: ['/anh.png', '/anh.png'] })),
    });
    expect(await screen.findByText('Bài cũ số 0.')).toBeTruthy();
    expect(main().textContent).toContain('26 bài viết'); // 24 + bài có ảnh + bài p4 trong dữ liệu mẫu
    expect(screen.queryByText('Bài có ảnh')).toBeNull();

    await user.click(screen.getByRole('button', { name: 'Hình ảnh' }));
    expect(screen.getByText('Các bài gần đây không có hình ảnh')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Xem ảnh trong các bài cũ hơn' }));
    await waitFor(() => expect(document.querySelectorAll('a[href="/anh.png"]')).toHaveLength(1)); // một ảnh chỉ hiện một lần
    await user.click(screen.getByRole('button', { name: 'Bài viết' }));
    expect(screen.getByText('Bài có ảnh')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Xem thêm bài viết' })).toBeNull();
  });

  it('bài ghim đứng đầu; bài nhóm, bài của Trang không hiện', async () => {
    renderApp('/profile/f2', {
      seed: () =>
        void db.posts.push(
          makePost('ghim', 'f2', 'Bài ghim', 9000, { pinned: true }),
          makePost('nhom', 'f2', 'Bài nhóm', 1, { groupId: 'g1', groupStatus: 'approved' }),
          makePost('trang', 'f2', 'Bài trang', 1, { pageId: 'pg3' })
        ),
    });
    await screen.findByText('Bài ghim');
    expect(articles()).toEqual(['ghim', 'p4']);
  });

  it('xoá bài rồi bấm "Xem thêm" → không bỏ sót bài nào', async () => {
    const { user } = renderApp('/profile/u1', { seed: () => void (db.posts = manyPosts(25, 'u1', 'Bài')) });
    const more = await moreButton();
    await act(async () => {
      db.posts = db.posts.filter((p) => p.id !== 'Bài3');
      serverEmit('post:delete', { postId: 'Bài3' });
    });
    await user.click(more);
    await screen.findByText('Bài số 24.');
    expect(articles()).toHaveLength(24);
  });

  it('tải lỗi → màn hình lỗi, "Thử lại" được; tải thêm lỗi → báo lỗi, vẫn bấm lại được', async () => {
    const { user } = renderApp('/profile/f2', {
      seed: () => {
        db.posts.push(...manyPosts(25, 'f2', 'Bài'));
        db.failNext.add('GET /users/f2/posts');
      },
    });
    expect((await screen.findByRole('alert')).textContent).toContain('Không tải được bài viết');
    await user.click(screen.getByRole('button', { name: 'Thử lại' }));
    const more = await moreButton();
    db.failNext.add('GET /users/f2/posts');
    await user.click(more);
    expect(await screen.findByText('Không tải thêm được bài viết. Bạn thử lại nhé.')).toBeTruthy();
    await user.click(await moreButton());
    expect(await screen.findByText('Bài số 24.')).toBeTruthy();
  });

  it('chuyển nhanh từ người này sang người khác → kết quả đến muộn của người trước bị bỏ qua', async () => {
    let releaseOld!: () => void;
    apiModule.api.get = ((p: string) => {
      if (!p.startsWith('/users/f1/posts')) return originalGet(p);
      return new Promise((resolve) => (releaseOld = () => resolve(originalGet(p))));
    }) as typeof originalGet;
    const { user } = renderApp('/profile/f1', { seed: () => void db.posts.push(...manyPosts(25, 'f1', 'Của Một')) });
    await screen.findByRole('heading', { name: 'Bạn Một', level: 1 });
    await user.click(screen.getByRole('button', { name: /^Bạn bè \(/ }));
    await user.click(within(main()).getByRole('link', { name: /Bạn Hai/ }));
    await screen.findByText('Bài của bạn hai (chỉ bạn bè)');
    await act(async () => releaseOld());
    expect(main().textContent).toContain('1 bài viết');
    expect(screen.queryByRole('button', { name: 'Xem thêm bài viết' })).toBeNull();
  });
});

describe('Trang bài viết đã lưu', () => {
  it('thấy cả bài lưu từ lâu (bảng tin chưa tải tới); bỏ lưu thì bài biến mất và số đếm giảm', async () => {
    const { user } = renderApp('/saved', {
      seed: () => void db.posts.push(...manyPosts(30, 's1', 'Khác'), ...manyPosts(22, 'f2', 'Đã lưu', { isSaved: true, createdAt: minutesAgo(9000) })),
    });
    expect(await screen.findByText('Bạn đã lưu 22 bài viết')).toBeTruthy();
    expect(articles()).toHaveLength(20);
    await user.click(await moreButton());
    await waitFor(() => expect(articles()).toHaveLength(22));
    const card = within(post('Đã lưu0'));
    await user.click(card.getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    await user.click(await card.findByText('Bỏ lưu bài viết'));
    expect(await screen.findByText('Bạn đã lưu 21 bài viết')).toBeTruthy();
    expect(post('Đã lưu0')).toBeNull();
  });
});

describe('Bảng tin không bị lẫn bài tải ở trang khác', () => {
  it('xem trang cá nhân rồi về bảng tin: bài cũ chưa hiện sớm, tải tới đâu hiện tới đó, đúng thứ tự, không sót', async () => {
    const { user } = renderApp('/profile/f2', { seed: () => void (db.posts = [...manyPosts(30, 's1', 'Mới'), makePost('cu', 'f2', 'Bài rất cũ', 9000)]) });
    await screen.findByText('Bài rất cũ');
    await user.click(screen.getAllByRole('link', { name: /Bảng tin/ })[0]);
    await screen.findByText('Mới số 0.');
    // Chưa có "Bài rất cũ" vì ở giữa còn 10 bài chưa tải
    expect(articles()).toEqual(Array.from({ length: 20 }, (_, i) => `Mới${i}`));
    await user.click(await moreButton());
    await screen.findByText('Bài rất cũ');
    expect(articles()).toEqual([...Array.from({ length: 30 }, (_, i) => `Mới${i}`), 'cu']);
  });

  it('mở thẳng /post/:id mà bảng tin tải xong SAU → bài vẫn còn, không báo "Không tìm thấy"', async () => {
    let releaseFeed!: () => void;
    apiModule.api.get = ((p: string) => {
      if (p !== '/posts?limit=20') return originalGet(p);
      return new Promise((resolve) => (releaseFeed = () => resolve({ posts: [] })));
    }) as typeof originalGet;
    renderApp('/post/p3');
    await screen.findByText('Bài của người lạ');
    await act(async () => releaseFeed());
    expect(screen.getByText('Bài của người lạ')).toBeTruthy();
    expect(screen.queryByText('Không tìm thấy bài viết')).toBeNull();
  });
});

describe('Nhóm và Trang: xem được bài ngoài trang đầu', () => {
  it.each([
    ['/groups/g1', { groupId: 'g1', groupStatus: 'approved' as const }],
    ['/pages/pg1', { pageId: 'pg1', pageName: 'Trang Công Nghệ' }],
  ])('%s có 23 bài → bấm "Xem thêm" thấy đủ', async (path, extra) => {
    const { user } = renderApp(path, { seed: () => void db.posts.push(...manyPosts(23, 'f1', 'Bài', extra)) });
    await user.click(await moreButton());
    await waitFor(() => expect(articles()).toHaveLength(23));
  });

  it.each([
    ['/groups/g1', '/groups/g3', 'Nhóm Của Bạn Một', /^Nhóm$/, false],
    ['/groups/g1', '/groups/g3', 'Nhóm Của Bạn Một', /^Nhóm$/, true],
    ['/pages/pg1', '/pages/pg3', 'Trang Đã Theo Dõi', /^Trang$/, false],
    ['/pages/pg1', '/pages/pg3', 'Trang Đã Theo Dõi', /^Trang$/, true],
  ])('%s tải chậm rồi chuyển sang %s: dữ liệu đến muộn không ghi đè (%s, %s, tải lỗi: %s)', async (slowPath, nextPath, nextName, menu, fails) => {
    const releases: (() => void)[] = [];
    apiModule.api.get = ((p: string) => {
      if (p !== slowPath) return originalGet(p);
      return new Promise((resolve, reject) => releases.push(() => (fails ? reject(new Error('mạng')) : resolve(originalGet(p)))));
    }) as typeof originalGet;
    const { user } = renderApp(slowPath);
    await user.click((await screen.findAllByRole('link', { name: menu }))[0]);
    const followingTab = screen.queryByRole('button', { name: 'Đang theo dõi' }); // chỉ trang danh sách Trang có tab này
    if (followingTab) await user.click(followingTab);
    const link = await waitFor(() => document.querySelector(`main a[href="${nextPath}"]`) ?? Promise.reject(new Error('chưa có liên kết')));
    await user.click(link as Element);
    await screen.findByRole('heading', { name: nextName, level: 1 });
    expect(releases.length).toBeGreaterThan(0);
    await act(async () => releases.forEach((release) => release()));
    expect(screen.getByRole('heading', { name: nextName, level: 1 })).toBeTruthy();
  });
});

describe('Chat realtime', () => {
  it('có người thả cảm xúc vào tin cũ → cập nhật cảm xúc, KHÔNG báo "có tin mới"', async () => {
    const { container } = await openChat();
    act(() => serverEmit('message:update', { conversationId: 'cv1', message: { ...db.messages.cv1[1], reactions: { f1: '👏' } } }));
    expect(await within(container).findByText('👏')).toBeTruthy();
    expect(screen.queryByText(/^Bạn Một: /)).toBeNull();
    act(() => serverEmit('message:update', { conversationId: 'chưa-mở', message: message({ id: 'x' }) })); // hội thoại chưa tải tin → bỏ qua
  });

  it('người kia thu hồi tin cuối → danh sách chat ghi "Tin nhắn đã được thu hồi"', async () => {
    const { user } = renderApp('/', { seed: () => void (db.conversations[0].lastMessage = message({ id: 'last', content: 'bí mật' })) });
    await feedLoaded();
    act(() => serverEmit('message:update', { conversationId: 'cv1', message: message({ id: 'last', content: '', isRecalled: true }) }));
    await user.click(screen.getByRole('button', { name: 'Tin nhắn' }));
    expect(await screen.findByText('Tin nhắn đã được thu hồi')).toBeTruthy();
    expect(screen.queryByText('bí mật')).toBeNull();
  });

  it('người kia vừa đọc → tin của mình chuyển sang "Đã xem" ngay; hội thoại lạ thì bỏ qua', async () => {
    await openChat(() => void db.messages.cv1.push(message({ id: 'cua-minh', senderId: 'u1', content: 'đọc chưa?' })));
    expect(screen.getByText('Đã gửi')).toBeTruthy();
    act(() => serverEmit('message:read', { conversationId: 'không-có', userId: 'f1' }));
    expect(screen.getByText('Đã gửi')).toBeTruthy();
    act(() => serverEmit('message:read', { conversationId: 'cv1', userId: 'f1' }));
    expect(await screen.findByText('Đã xem')).toBeTruthy();
  });

  it('báo "đã đọc" khi chưa tải tin của hội thoại đó → không lỗi', async () => {
    renderApp('/');
    await feedLoaded();
    expect(() => act(() => serverEmit('message:read', { conversationId: 'cv1', userId: 'f1' }))).not.toThrow();
  });

  it('cửa sổ chat đang mở mà có tin mới → tự đánh dấu đã đọc; đang thu nhỏ thì chưa, mở rộng ra mới đánh dấu', async () => {
    const { user } = await openChat();
    const reads = () => countCalls('POST', '/messages/conversations/cv1/read');
    act(() => serverEmit('message:new', { conversationId: 'cv1', message: message() }));
    await waitFor(() => expect(reads()).toBe(1));

    await user.click(screen.getByRole('button', { name: 'Thu nhỏ' }));
    act(() => serverEmit('message:new', { conversationId: 'cv1', message: message({ id: 'in2' }) }));
    expect(reads()).toBe(1);
    await user.click(screen.getAllByText('Bạn Một').find((el) => el.closest('.fixed.bottom-0'))!);
    await waitFor(() => expect(reads()).toBe(2));
  });

  it('tin hệ thống → thông báo chỉ có nội dung (không phải "undefined: ...")', async () => {
    renderApp('/');
    await feedLoaded();
    act(() =>
      serverEmit('message:new', {
        conversationId: 'cv1',
        message: message({ kind: 'system', senderId: '', senderName: undefined, content: 'Bạn Một đã đổi màu chủ đề.' }),
      })
    );
    expect((await screen.findAllByText('Bạn Một đã đổi màu chủ đề.')).length).toBeGreaterThan(0);
    expect(screen.queryByText(/undefined/)).toBeNull();
  });

  it('danh sách chat: cuộc trò chuyện vừa có tin nhảy lên đầu; tin chia sẻ bài viết có nhãn đúng', async () => {
    const { user } = renderApp('/', {
      seed: () => {
        const friend = db.users.find((u) => u.id === 'f2')!;
        db.conversations.unshift({ id: 'cv2', isGroup: false, participants: [db.me, friend], nicknames: {}, unreadCount: 0, updatedAt: minutesAgo(1) });
      },
    });
    await feedLoaded();
    phoneScreen(); // màn hình nhỏ: cửa sổ chat không tự bật lên
    act(() => serverEmit('message:new', { conversationId: 'cv1', message: message({ content: '', sharedPostId: 'p1' }) }));
    await user.click(screen.getByRole('button', { name: /Tin nhắn/ }));
    await screen.findByRole('heading', { name: 'Đoạn chat' });
    const rows = screen.getAllByRole('button').map((b) => b.textContent ?? '');
    const first = rows.findIndex((t) => t.includes('Bạn Một') && t.includes('Đã chia sẻ một bài viết'));
    const second = rows.findIndex((t) => t.includes('Bạn Hai'));
    expect(first).toBeGreaterThan(-1);
    expect(first).toBeLessThan(second);
  });
});

describe('Gửi lỗi thì không mất nội dung vừa viết', () => {
  const imageInput = (container: HTMLElement) => container.querySelector<HTMLInputElement>('form input[type="file"][accept="image/*"]')!;
  const imageFile = (name: string) => new File(['x'], name, { type: 'image/png' });

  it('tin nhắn kèm ảnh', async () => {
    const { user, input, container } = await openChat();
    await user.click(screen.getByRole('button', { name: 'Đính kèm' }));
    await user.upload(imageInput(container), imageFile('anh.png'));
    await screen.findByRole('button', { name: 'Bỏ tệp đính kèm' });
    await user.type(input, 'đừng mất nhé');
    db.failNext.add('POST /messages/conversations/cv1/messages');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Lỗi máy chủ giả lập')).toBeTruthy();
    expect(input.value).toBe('đừng mất nhé');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    await waitFor(() => expect(input.value).toBe(''));
    const sent = calls.filter((c) => c.method === 'POST' && c.path === '/messages/conversations/cv1/messages').at(-1)!;
    expect(sent.body).toMatchObject({ content: 'đừng mất nhé', attachments: [{ name: 'anh.png' }] });
  });

  it('gửi lỗi nhưng đã gõ tin khác → giữ tin mới', async () => {
    const { user, input } = await openChat();
    let failNow!: () => void;
    apiModule.api.post = ((p: string, b?: unknown) => {
      if (!p.endsWith('/messages')) return originalPost(p, b);
      return new Promise((_, reject) => (failNow = () => reject(new Error('mạng'))));
    }) as typeof originalPost;
    await user.type(input, 'tin cũ');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));
    await user.type(input, 'tin mới');
    await act(async () => failNow());
    expect(input.value).toBe('tin mới');
  });

  it('bình luận và câu trả lời', async () => {
    const { user } = renderApp('/post/p2');
    const box = (await screen.findByPlaceholderText(/Viết bình luận/)) as HTMLTextAreaElement;
    await user.type(box, 'bình luận dài');
    db.failNext.add('POST /comments');
    await user.click(screen.getByRole('button', { name: 'Gửi bình luận' }));
    await waitFor(() => expect(box.value).toBe('bình luận dài'));

    await user.click(await screen.findByRole('button', { name: 'Trả lời' }));
    await user.type(screen.getByPlaceholderText('Trả lời Bạn Một...'), 'trả lời dài');
    db.failNext.add('POST /comments');
    await user.click(screen.getByRole('button', { name: 'Gửi trả lời' }));
    await waitFor(() => expect((screen.getByPlaceholderText('Trả lời Bạn Một...') as HTMLInputElement).value).toBe('trả lời dài'));
  });

  it('trả lời story', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    await user.click((await screen.findAllByRole('button', { name: /Bạn Một/ }))[0]);
    const dialog = within(await screen.findByRole('dialog', { name: 'Xem tin' }));
    const input = dialog.getByPlaceholderText('Gửi tin nhắn cho Bạn Một...') as HTMLInputElement;
    await user.type(input, 'đẹp quá');
    db.failNext.add('POST /messages/conversations/cv1/messages');
    await user.click(dialog.getByRole('button', { name: 'Gửi' }));
    await waitFor(() => expect(input.value).toBe('đẹp quá'));
    expect(screen.queryByText('Đã gửi tới Bạn Một')).toBeNull();
    await user.click(dialog.getByRole('button', { name: 'Gửi' }));
    expect(await screen.findByText('Đã gửi tới Bạn Một')).toBeTruthy();
  });
});

describe('Không mở được cuộc trò chuyện (vd bị chặn) → báo lỗi, không sập, không mở cửa sổ trống', () => {
  const fail = () => void db.failNext.add('POST /messages/conversations');

  it('nút "Nhắn tin" ở trang cá nhân', async () => {
    const { user } = renderApp('/profile/f2', { seed: fail });
    await user.click(await screen.findByRole('button', { name: 'Nhắn tin' }));
    expect(await screen.findByText('Lỗi máy chủ giả lập')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Nhập tin nhắn...')).toBeNull();
  });

  it('tạo nhóm chat: giữ nguyên người đã chọn để thử lại', async () => {
    const { user } = renderApp('/', { seed: fail });
    await feedLoaded();
    await user.click(screen.getByRole('button', { name: 'Tin nhắn' }));
    await user.click(await screen.findByRole('button', { name: 'Tin nhắn mới' }));
    const panel = within(screen.getByText(/Chọn 1 người để nhắn riêng/).parentElement!);
    for (const name of ['Bạn Một', 'Bạn Hai']) await user.click(panel.getByText(name));
    await user.type(panel.getByPlaceholderText('Đặt tên nhóm chat...'), 'Nhóm mới');
    await user.click(panel.getByRole('button', { name: 'Tạo nhóm (2 người)' }));
    expect(await screen.findByText('Lỗi máy chủ giả lập')).toBeTruthy();
    await user.click(panel.getByRole('button', { name: 'Tạo nhóm (2 người)' }));
    expect(await screen.findByPlaceholderText('Nhập tin nhắn...')).toBeTruthy();
  });

  it('gửi bài viết cho bạn bè', async () => {
    const { user } = renderApp('/post/p3', { seed: fail });
    await screen.findByText('Bài của người lạ');
    await user.click(within(post('p3')).getByRole('button', { name: /Chia sẻ/ }));
    await user.click(await screen.findByText(/Gửi cho bạn bè|Gửi qua tin nhắn/));
    await user.click(await within(await screen.findByRole('dialog')).findByText('Bạn Hai'));
    expect(await screen.findByText('Lỗi máy chủ giả lập')).toBeTruthy();
    expect(calls.some((c) => c.path.endsWith('/share-post'))).toBe(false);
  });
});

describe('Xoá bình luận có câu trả lời', () => {
  const seed = () => {
    db.posts.find((p) => p.id === 'p2')!.commentsCount = 3;
    db.comments.push(
      { id: 'c2', postId: 'p2', author: makeUser('f2', 'Bạn Hai'), content: 'Câu trả lời con', createdAt: minutesAgo(10), likes: [], parentId: 'c1' },
      { id: 'c3', postId: 'p2', author: makeUser('f2', 'Bạn Hai'), content: 'Bình luận khác', createdAt: minutesAgo(5), likes: [] }
    );
  };

  it('tự xoá → cả câu trả lời biến mất, số bình luận trừ đúng', async () => {
    const { user } = renderApp('/post/p2', {
      seed: () => {
        seed();
        db.comments.find((c) => c.id === 'c1')!.author = db.me; // bình luận của mình thì mới có nút Xoá
      },
    });
    const item = await waitFor(() => document.getElementById('comment-c1') ?? Promise.reject(new Error('chưa tải')));
    await user.click(within(item).getAllByRole('button', { name: 'Xoá' })[0]);
    await user.click(within(await screen.findByRole('alertdialog')).getAllByRole('button').at(-1)!);
    await waitFor(() => expect(screen.queryByText('Bình luận đầu tiên')).toBeNull());
    expect(screen.queryByText('Câu trả lời con')).toBeNull();
    expect(screen.getByText('Bình luận khác')).toBeTruthy();
    expect(post('p2').textContent).toContain('1 bình luận');
  });

  it('người khác xoá (realtime)', async () => {
    renderApp('/post/p2', { seed });
    await screen.findByText('Bình luận đầu tiên');
    act(() => serverEmit('comment:delete', { postId: 'p2', commentId: 'c1', removedCount: 2 }));
    expect(screen.queryByText('Câu trả lời con')).toBeNull();
    expect(post('p2').textContent).toContain('1 bình luận');
  });
});

describe('Khác', () => {
  it('đổi mật khẩu → dùng token mới và kết nối lại realtime (server đã huỷ token cũ)', async () => {
    const before = socketStats.reconnects;
    const { user } = renderApp('/settings');
    await user.type(await screen.findByLabelText('Mật khẩu hiện tại'), 'secret123');
    await user.type(screen.getByLabelText('Mật khẩu mới'), 'matkhaumoi');
    await user.type(screen.getByLabelText('Xác nhận mật khẩu mới'), 'matkhaumoi');
    await user.click(screen.getByRole('button', { name: 'Cập nhật mật khẩu' }));
    await screen.findByText('Đã đổi mật khẩu! Các thiết bị khác đã được đăng xuất.');
    expect(apiModule.getToken()).toBe('token-moi');
    expect(socketStats.reconnects).toBe(before + 1);
  });

  it('đang xem story mà có story mới đăng → không bị nhảy sang story khác', async () => {
    const story = (id: string, text: string): Story => ({ ...db.stories[0], id, textContent: text });
    const { user } = renderApp('/', { seed: () => void db.stories.push(story('st2', 'Story thứ hai')) });
    await feedLoaded();
    await user.click((await screen.findAllByRole('button', { name: /Bạn Một/ }))[0]);
    const dialog = within(await screen.findByRole('dialog', { name: 'Xem tin' }));
    const showing = dialog.getByText(/Story/).textContent;
    act(() => serverEmit('story:new', { story: story('st3', 'Story vừa đăng') }));
    expect(dialog.getByText(/Story/).textContent).toBe(showing);
  });

  it('màn hình điện thoại: bấm bài viết được chia sẻ trong chat → đóng chat để thấy bài', async () => {
    const { user, location } = await openChat(() => void db.messages.cv1.push(message({ id: 'ms', content: 'xem nè', sharedPostId: 'p3' })));
    phoneScreen();
    await user.click(await screen.findByRole('link', { name: '📄 Xem bài viết được chia sẻ' }));
    expect(location()).toBe('/post/p3');
    expect(screen.queryByPlaceholderText('Nhập tin nhắn...')).toBeNull();
  });

  it('bấm đúp "Xem thêm thông báo" → không bị trùng thông báo', async () => {
    const many = Array.from({ length: 35 }, (_, i) => ({
      id: `x${i}`,
      userId: 'u1',
      actor: makeUser('f1', 'Bạn Một'),
      type: 'system' as const,
      content: `tb số ${i}.`,
      isRead: true,
      createdAt: minutesAgo(i),
    }));
    const { user } = renderApp('/notifications', { seed: () => void (db.notifications = many) });
    await user.dblClick(await screen.findByRole('button', { name: 'Xem thêm thông báo' }));
    await screen.findByText(/tb số 34\./);
    expect(screen.getAllByText(/tb số \d+\./)).toHaveLength(35);
  });
});
