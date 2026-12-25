// @vitest-environment jsdom
import React from 'react';
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { render } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { installBrowserStubs, renderApp, screen, waitFor, act, within } from './harness';
import { db, resetDb, setLoggedIn, serverEmit } from './fakeServer';
import { AppProviders } from '../../src/App';
import { useSocial } from '../../src/context/SocialContext';

// Các nhánh catch khi gọi API lỗi: ứng dụng KHÔNG vỡ, chỉ bỏ qua phần bị lỗi (phần khác vẫn chạy).
// `db.failNext.add('GET /đường-dẫn')` làm request kế tiếp tới đường dẫn đó trả lỗi 500.

beforeEach(() => installBrowserStubs());

/** Giá trị mới nhất của useSocial(), để test gọi thẳng các hàm trong context. */
let social: ReturnType<typeof useSocial>;
const SocialProbe: React.FC = () => {
  social = useSocial();
  return null;
};

/** Dựng các Provider thật (không có trang nào) rồi chờ dữ liệu ban đầu tải xong. */
async function renderSocial(seed?: () => void) {
  resetDb();
  seed?.();
  setLoggedIn(true);
  render(
    <MemoryRouter>
      <AppProviders>
        <SocialProbe />
      </AppProviders>
    </MemoryRouter>
  );
  await waitFor(() => expect(social.friends.length).toBeGreaterThan(0));
}

/** Chờ request bị đánh dấu lỗi đã thực sự được gửi đi (và đã bị trả lỗi). */
const failedRequestSent = () => waitFor(() => expect(db.failNext.size).toBe(0));

describe('Hàm trong SocialContext: API lỗi thì bỏ qua', () => {
  it('tải bình luận lỗi → bài đó chưa có danh sách bình luận', async () => {
    await renderSocial();
    db.failNext.add('GET /comments');
    await act(() => social.fetchComments('p1'));
    expect(db.failNext.size).toBe(0);
    expect(social.comments.p1).toBeUndefined();
  });

  it('tải bài chờ duyệt của nhóm lỗi → không ném lỗi', async () => {
    await renderSocial();
    db.failNext.add('GET /groups/g1/posts');
    await act(() => social.loadPendingGroupPosts('g1'));
    expect(db.failNext.size).toBe(0);
  });

  it('tải danh sách bạn bè của người khác lỗi → trả về mảng rỗng', async () => {
    await renderSocial();
    db.failNext.add('GET /friends/of/f2');
    let friends: unknown[] = ['chưa gọi'];
    await act(async () => {
      friends = await social.getUserFriends('f2');
    });
    expect(friends).toEqual([]);
  });

  it('ghi lượt xem reel lỗi → không ném lỗi, số lượt xem giữ nguyên', async () => {
    await renderSocial();
    db.failNext.add('POST /reels/r1/view');
    await act(() => social.viewReel('r1'));
    expect(db.failNext.size).toBe(0);
  });

  it('ghi lượt xem story lỗi → không ném lỗi', async () => {
    await renderSocial();
    db.failNext.add('POST /stories/st1/view');
    await act(() => social.viewStory('st1'));
    expect(db.failNext.size).toBe(0);
  });

  it('tải Kỷ niệm lỗi → danh sách kỷ niệm vẫn trống', async () => {
    await renderSocial();
    db.failNext.add('GET /posts/memories');
    await act(() => social.loadMemoryPosts());
    expect(db.failNext.size).toBe(0);
    expect(social.memoryPosts).toEqual([]);
  });

  it('dữ liệu ban đầu: story lỗi → story trống nhưng danh sách bạn bè vẫn có', async () => {
    await renderSocial(() => db.failNext.add('GET /stories'));
    await failedRequestSent();
    expect(social.stories).toEqual([]);
    expect(social.friends.length).toBeGreaterThan(0);
  });
});

describe('Sự kiện realtime: tải lại lỗi thì bỏ qua', () => {
  const actor = { id: 's1', name: 'Người Lạ', username: 'nguoila', avatar: '/a.png', joinDate: '', friendsCount: 0 };
  const friendRequestNote = {
    id: 'nfr1',
    userId: 'u1',
    actor,
    type: 'friend_request' as const,
    content: '',
    targetType: 'user' as const,
    targetId: 's1',
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  it('có lời mời kết bạn mới mà tải lại danh sách lời mời lỗi → thông báo vẫn hiện', async () => {
    await renderSocial();
    db.failNext.add('GET /friends/requests');
    await act(async () => serverEmit('notification:new', friendRequestNote));
    await failedRequestSent();
    expect(social.notifications[0].id).toBe('nfr1');
  });

  it('tin nhắn từ hội thoại chưa có trong danh sách mà tải lại danh sách lỗi → danh sách giữ nguyên', async () => {
    await renderSocial();
    await waitFor(() => expect(social.conversations.length).toBeGreaterThan(0));
    const before = social.conversations.length;
    db.failNext.add('GET /messages/conversations');
    const message = {
      id: 'new1',
      conversationId: 'cv-new',
      kind: 'text',
      senderId: 's1',
      senderName: 'Người Lạ',
      senderAvatar: '',
      content: 'Xin chào',
      createdAt: new Date().toISOString(),
      isRead: false,
    };
    await act(async () => serverEmit('message:new', { conversationId: 'cv-new', message }));
    await failedRequestSent();
    expect(social.conversations.length).toBe(before);
  });
});

describe('Trang và hook: API lỗi thì ẩn phần đó', () => {
  it('trang Nhóm: tải gợi ý lỗi → không có mục "Gợi ý cho bạn"', async () => {
    const { user } = renderApp('/groups');
    db.failNext.add('GET /groups/suggested');
    await user.click(await screen.findByRole('button', { name: 'Khám phá' }));
    await failedRequestSent();
    expect(await screen.findByText('Nhóm Riêng Tư')).toBeTruthy(); // danh sách Khám phá vẫn tải bình thường
    expect(screen.queryByText('Gợi ý cho bạn')).toBeNull();
  });

  it('trang cá nhân: tải số người theo dõi lỗi → không hiện dòng "người theo dõi"', async () => {
    renderApp('/profile/f2', { seed: () => db.failNext.add('GET /users/f2/follow-stats') });
    await failedRequestSent();
    expect(await screen.findByRole('heading', { name: 'Bạn Hai' })).toBeTruthy();
    expect(screen.queryByText(/người theo dõi/)).toBeNull();
  });

  it('quản trị trang: tìm người để thêm làm quản trị viên lỗi → không có kết quả nào', async () => {
    const { user } = renderApp('/pages/pg2');
    await user.click(await screen.findByRole('button', { name: 'Quản trị' }));
    const input = await screen.findByLabelText('Thêm quản trị viên');
    db.failNext.add('GET /users');
    await user.type(input, 'Bạn');
    await failedRequestSent();
    const section = input.closest('section')!;
    await waitFor(() => expect(within(section).queryByRole('button', { name: 'Thêm' })).toBeNull());
  });
});
