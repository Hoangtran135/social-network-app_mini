import { FriendRequest, NotificationItem, User } from '../../../types';
import { api } from '../../../utils/api';
import { notificationPlain } from '../../../utils/notificationText';
import { SocialStore } from '../store';
import { EventHandlers } from './types';

/** Hai việc về tài khoản mà SocialContext nhờ AuthContext làm. */
export interface AccountActions {
  logout: () => void;
  refreshUser: () => Promise<unknown>;
}

/** Đưa một người lên đầu danh sách (không trùng lặp). */
function putFirst(user: User) {
  return (list: User[]) => [user, ...list.filter((item) => item.id !== user.id)];
}

/** Sự kiện về thông báo, lời mời kết bạn và tài khoản. */
export function accountEvents(store: SocialStore, account: AccountActions): EventHandlers {
  const { setNotifications, setFriendRequests, setSentFriendRequests, setFriends, setFollowing, showToast } = store;

  return {
    'notification:new': (notification: NotificationItem) => {
      setNotifications((list) => [notification, ...list]);
      showToast(notificationPlain(notification), 'info', undefined, { notification });
      if (notification.type === 'friend_accept') {
        const newFriend = notification.actor;
        setSentFriendRequests((list) => list.filter((request) => request.receiverId !== newFriend.id));
        setFriends(putFirst(newFriend));
        setFollowing(putFirst(newFriend)); // kết bạn = tự động theo dõi nhau
      }
      // Thông báo không kèm lời mời → tải lại danh sách để có id lời mời (dùng cho nút Chấp nhận / Từ chối)
      if (notification.type === 'friend_request') {
        const reloadRequests = async () => {
          try {
            const data = await api.get<{ requests: FriendRequest[] }>('/friends/requests');
            setFriendRequests(data.requests);
          } catch {
            // lỗi thì thôi, lần tải sau sẽ có
          }
        };
        reloadRequests();
      }
    },
    // Đã đọc thông báo ở tab / thiết bị khác của mình → tắt chấm chưa đọc ở đây. Không có id = đã đọc tất cả.
    'notifications:read': ({ id }: { id?: string }) => {
      setNotifications((list) => list.map((item) => (!id || item.id === id ? { ...item, isRead: true } : item)));
    },

    'friend-request:rejected': ({ requestId }: { requestId: string }) => {
      setSentFriendRequests((list) => list.filter((request) => request.id !== requestId));
    },
    'friend-request:cancelled': ({ requestId }: { requestId: string }) => {
      setFriendRequests((list) => list.filter((request) => request.id !== requestId));
    },
    'friend:removed': ({ userId }: { userId: string }) => {
      setFriends((list) => list.filter((friend) => friend.id !== userId));
    },

    // Quản trị hệ thống khoá tài khoản này → đăng xuất ngay (trang đăng nhập sẽ hiện lý do khi đăng nhập lại)
    'account:banned': () => {
      account.logout();
    },
    // Vừa được cấp / thu hồi quyền quản trị → tải lại thông tin để menu và trang /admin khớp ngay
    'account:role': () => {
      account.refreshUser();
    },
  };
}
