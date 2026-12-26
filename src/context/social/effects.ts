import { useEffect } from 'react';
import { Conversation, Story, User } from '../../types';
import { api } from '../../utils/api';
import { SocialStore } from './store';
import { loadFriendsData } from './friends';
import { STORIES_PER_PAGE } from './stories';
import { loadFirstNotifications } from './notifications';

// CÁC HIỆU ỨNG TẢI DỮ LIỆU của SocialContext.

/** Mỗi khi người đăng nhập thay đổi: tải dữ liệu ban đầu; đăng xuất thì xoá sạch dữ liệu của người cũ. */
export function useInitialLoad(store: SocialStore, myId?: string) {
  useEffect(() => {
    if (!myId) {
      const listSetters = [
        store.setPosts,
        store.setForYouPosts,
        store.setStories,
        store.setFriends,
        store.setFollowing,
        store.setFriendRequests,
        store.setSentFriendRequests,
        store.setConversations,
        store.setNotifications,
      ];
      listSetters.forEach((set) => set([]));
      store.setHasMoreStories(false);
      store.setComments({});
      store.setMessages({});
      store.setTyping({});
      store.setForYouStatus('loading');
      store.setNotificationsStatus('loading');
      store.setFriendsStatus('loading');
      return;
    }
    // Mỗi API tải riêng; một cái lỗi thì các cái khác vẫn hiển thị được
    const load = async <T>(path: string, onData: (data: T) => void) => {
      try {
        const data = await api.get<T>(path);
        onData(data);
      } catch {
        // lỗi thì phần này để trống, các phần khác vẫn hiển thị
      }
    };
    load<{ users: User[] }>('/users/me/following', (d) => store.setFollowing(d.users));
    load<{ stories: Story[]; hasMore: boolean }>(`/stories?limit=${STORIES_PER_PAGE}`, (d) => {
      store.setStories(d.stories);
      store.setHasMoreStories(d.hasMore);
    });
    loadFriendsData(store);
    load<{ conversations: Conversation[] }>('/messages/conversations', (d) => store.setConversations(d.conversations));
    loadFirstNotifications(store);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi người đăng nhập; store gồm các hàm được tạo mới mỗi lần render
  }, [myId]);
}

/** Vừa chặn ai đó → ẩn ngay bài viết, bạn bè, người đang theo dõi và chat 1-1 với người đó. */
export function useHideBlockedUsers(store: SocialStore, blockedUserIds: string[] = []) {
  const blockedKey = blockedUserIds.join(',');
  useEffect(() => {
    const blocked = new Set(blockedUserIds);
    if (blocked.size === 0) return;
    store.updatePosts((list) => list.filter((p) => !blocked.has(p.author.id)));
    store.setFriends((list) => list.filter((f) => !blocked.has(f.id)));
    store.setFollowing((list) => list.filter((f) => !blocked.has(f.id)));
    store.setConversations((list) => list.filter((c) => c.isGroup || !c.participants.some((p) => blocked.has(p.id))));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- blockedKey là chuỗi đại diện cho danh sách chặn: chỉ chạy khi danh sách chặn thực sự đổi
  }, [blockedKey]);
}
