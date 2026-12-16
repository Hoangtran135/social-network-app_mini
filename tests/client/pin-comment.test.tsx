// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, post, screen, waitFor, within } from './harness';
import { db, calls, makeUser } from './fakeServer';
import type { Comment, Post } from '../../src/types';

// Ghim bình luận (chủ bài ghim 1 bình luận gốc lên đầu) và quyền xoá bình luận của người khác trong bài của mình.
// Dữ liệu mặc định: bài p2 là của tôi, có bình luận c1 của "Bạn Một"; bài p1 là của "Bạn Một".

beforeEach(() => installBrowserStubs());

const comment = (id: string, postId: string, content: string, minutesAgo: number, extra: Partial<Comment> = {}): Comment => ({
  id, postId, author: makeUser('f2', 'Bạn Hai'), content, createdAt: new Date(Date.now() - minutesAgo * 60000).toISOString(), likes: [], ...extra,
});

/** Mở khung bình luận của một bài trên bảng tin. */
const openComments = async (postId: string, seed?: () => void) => {
  const ctx = renderApp('/', { seed });
  await feedLoaded();
  await ctx.user.click(within(post(postId)).getByRole('button', { name: 'Bình luận' }));
  return { ...ctx, card: within(post(postId)) };
};

/** Khung của một bình luận theo id. */
const commentBox = (id: string) => within(document.getElementById(`comment-${id}`) as HTMLElement);
/** Thứ tự các bình luận gốc đang hiện (theo id). */
const topLevelOrder = (postId: string) =>
  Array.from(post(postId).querySelectorAll('[id^="comment-"]'))
    .filter((el) => !el.parentElement?.closest('[id^="comment-"]'))
    .map((el) => el.id.replace('comment-', ''));

describe('Ghim bình luận', () => {
  const twoComments = () => void db.comments.push(comment('c2', 'p2', 'Bình luận thứ hai', 10));

  it('chủ bài bấm "Ghim" → bình luận lên đầu, có nhãn; bấm "Bỏ ghim" → về chỗ cũ', async () => {
    const { user, card } = await openComments('p2', twoComments);
    await card.findByText('Bình luận thứ hai');
    expect(topLevelOrder('p2')).toEqual(['c1', 'c2']); // mặc định cũ nhất trước

    await user.click(commentBox('c2').getByRole('button', { name: 'Ghim' }));
    await waitFor(() => expect(topLevelOrder('p2')).toEqual(['c2', 'c1']));
    expect(commentBox('c2').getByText('Bình luận được ghim')).toBeTruthy();
    expect(screen.getByText('Đã ghim bình luận')).toBeTruthy();
    expect(calls.some((c) => c.method === 'POST' && c.path === '/posts/p2/pin-comment' && (c.body as { commentId: string }).commentId === 'c2')).toBe(true);

    await user.click(commentBox('c2').getByRole('button', { name: 'Bỏ ghim' }));
    await waitFor(() => expect(topLevelOrder('p2')).toEqual(['c1', 'c2']));
    expect(card.queryByText('Bình luận được ghim')).toBeNull();
    expect(screen.getByText('Đã bỏ ghim bình luận')).toBeTruthy();
  });

  it('bình luận đã ghim vẫn đứng đầu khi đổi cách sắp xếp', async () => {
    const pinnedOldest = () => {
      twoComments();
      db.posts.find((p) => p.id === 'p2')!.pinnedCommentId = 'c1';
    };
    const { user, card } = await openComments('p2', pinnedOldest);
    await card.findByText('Bình luận thứ hai');
    await user.selectOptions(card.getByLabelText('Sắp xếp bình luận'), 'newest');
    expect(topLevelOrder('p2')).toEqual(['c1', 'c2']);
  });

  it('câu trả lời không có nút "Ghim"', async () => {
    const withReply = () => void db.comments.push(comment('r1', 'p2', 'Câu trả lời', 5, { parentId: 'c1' }));
    const { card } = await openComments('p2', withReply);
    await card.findByText('Câu trả lời');
    expect(commentBox('c1').getAllByRole('button', { name: 'Ghim' })).toHaveLength(1); // chỉ của c1, không có của r1
  });

  it('ghim lỗi → báo lỗi, thứ tự không đổi', async () => {
    const { user, card } = await openComments('p2', twoComments);
    await card.findByText('Bình luận thứ hai');
    db.failNext.add('POST /posts/p2/pin-comment');
    await user.click(commentBox('c2').getByRole('button', { name: 'Ghim' }));
    expect(await screen.findByText('Lỗi máy chủ giả lập')).toBeTruthy(); // câu lỗi server trả về
    expect(topLevelOrder('p2')).toEqual(['c1', 'c2']);
  });
});

describe('Bài của người khác', () => {
  const commentsOnFriendPost = () => {
    db.comments.push(comment('o1', 'p1', 'Bình luận của Bạn Hai', 10));
    db.comments.push(comment('o2', 'p1', 'Bình luận của tôi', 5, { author: db.me }));
  };

  it('không có nút "Ghim"; chỉ xoá được bình luận của chính mình', async () => {
    const { card } = await openComments('p1', commentsOnFriendPost);
    await card.findByText('Bình luận của Bạn Hai');
    expect(card.queryByRole('button', { name: 'Ghim' })).toBeNull();
    expect(commentBox('o1').queryByRole('button', { name: 'Xoá' })).toBeNull();
    expect(commentBox('o2').getByRole('button', { name: 'Xoá' })).toBeTruthy();
  });
});

describe('Chủ bài xoá bình luận của người khác', () => {
  it('bài của tôi: bình luận của bạn bè có nút "Xoá"; xác nhận → bình luận biến mất', async () => {
    const { user, card } = await openComments('p2');
    await card.findByText('Bình luận đầu tiên');
    await user.click(commentBox('c1').getByRole('button', { name: 'Xoá' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Đồng ý' }));
    await waitFor(() => expect(card.queryByText('Bình luận đầu tiên')).toBeNull());
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/comments/c1')).toBe(true);
  });
});

describe('Người quản lý bài (chủ tường, quản trị viên nhóm / trang)', () => {
  /** Bài của `authorId` với một bình luận của "Bạn Hai"; `extra` gắn bài vào tường / nhóm / trang. */
  const managedPost = (authorId: string, extra: Partial<Post>) => () => {
    db.posts.unshift({
      id: 'm1', author: db.users.find((u) => u.id === authorId)!, content: 'Bài cần quản lý', privacy: 'public',
      createdAt: new Date().toISOString(), reactions: [], commentsCount: 1, sharesCount: 0, ...extra,
    });
    db.comments.push(comment('mc1', 'm1', 'Bình luận trong bài', 3));
  };
  /** Mở khung bình luận của bài m1 ở trang `path`. */
  const openManaged = async (path: string, seed: () => void) => {
    const ctx = renderApp(path, { seed });
    const card = within(await waitFor(() => {
      expect(post('m1')).toBeTruthy(); // chờ bài hiện ra
      return post('m1');
    }));
    await ctx.user.click(card.getByRole('button', { name: 'Bình luận' }));
    await card.findByText('Bình luận trong bài');
    return { ...ctx, card };
  };
  const hasManageButtons = () => !!commentBox('mc1').queryByRole('button', { name: 'Ghim' }) && !!commentBox('mc1').queryByRole('button', { name: 'Xoá' });

  it('chủ tường: có Ghim / Xoá ở bình luận và "Xoá khỏi trang cá nhân" ở menu bài', async () => {
    const { user, card } = await openManaged('/profile/u1', managedPost('f1', { wallOwnerId: 'u1', wallOwnerName: 'Trần Xuân Hoàng' }));
    expect(hasManageButtons()).toBe(true);

    await user.click(card.getByRole('button', { name: 'Tuỳ chọn bài viết' }));
    await user.click(card.getByRole('button', { name: 'Xoá khỏi trang cá nhân' }));
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Đồng ý' }));
    await waitFor(() => expect(document.getElementById('post-m1')).toBeNull());
    expect(calls.some((c) => c.method === 'DELETE' && c.path === '/posts/m1')).toBe(true);
  });

  it('quản trị viên nhóm (tôi là chủ nhóm g1): có Ghim / Xoá ở bình luận bài của thành viên', async () => {
    await openManaged('/groups/g1', managedPost('f1', { groupId: 'g1', groupName: 'Nhóm Công Khai', groupStatus: 'approved', privacy: 'only_me' }));
    expect(hasManageButtons()).toBe(true);
  });

  it('thành viên thường của nhóm (g3): không có Ghim / Xoá ở bình luận người khác', async () => {
    await openManaged('/groups/g3', managedPost('f1', { groupId: 'g3', groupName: 'Nhóm Của Bạn Một', groupStatus: 'approved', privacy: 'only_me' }));
    expect(hasManageButtons()).toBe(false);
  });

  it('quản trị viên trang (tôi là chủ pg2, bài do f2 đăng): có Ghim / Xoá', async () => {
    await openManaged('/pages/pg2', managedPost('f2', { pageId: 'pg2', pageName: 'Tiệm Của Tôi' }));
    expect(hasManageButtons()).toBe(true);
  });

  it('người xem trang không quản trị (pg1): không có Ghim / Xoá', async () => {
    await openManaged('/pages/pg1', managedPost('f1', { pageId: 'pg1', pageName: 'Trang Công Nghệ' }));
    expect(hasManageButtons()).toBe(false);
  });
});
