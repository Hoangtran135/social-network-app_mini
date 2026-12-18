import { FriendRequest, User } from '../../types';
import { api } from '../../utils/api';
import { SocialStore } from './store';

// PHẦN BẠN BÈ & THEO DÕI: danh sách bạn bè (server xếp người thân thiết trước), lời mời kết bạn, theo dõi / bỏ theo dõi.
// Kết bạn = tự động theo dõi nhau.

/** Tải bạn bè + lời mời nhận được + lời mời đã gửi (cũng dùng cho nút "Thử lại"). */
export async function loadFriendsData({ setFriendsStatus, setFriends, setFriendRequests, setSentFriendRequests }: SocialStore) {
  setFriendsStatus('loading');
  try {
    const [friendList, received, sent] = await Promise.all([
      api.get<{ friends: User[] }>('/friends'),
      api.get<{ requests: FriendRequest[] }>('/friends/requests'),
      api.get<{ requests: FriendRequest[] }>('/friends/requests/sent'),
    ]);
    setFriends(friendList.friends);
    setFriendRequests(received.requests);
    setSentFriendRequests(sent.requests);
    setFriendsStatus('ready');
  } catch {
    setFriendsStatus('error');
  }
}

export function friendsPart(store: SocialStore) {
  const { friends, setFriends, friendRequests, setFriendRequests, sentFriendRequests, setSentFriendRequests, following, setFollowing } = store;
  const { attempt, showToast } = store;

  /** Đưa một người lên đầu danh sách đang theo dõi (không trùng lặp). */
  const addToFollowing = (user: User) => setFollowing((list) => [user, ...list.filter((f) => f.id !== user.id)]);

  return {
    // ===== Theo dõi =====
    following,

    /** Theo dõi một người; trả về số người theo dõi mới của họ (undefined nếu lỗi). */
    followUser: (user: User) =>
      attempt(async () => {
        const d = await api.post<{ followersCount: number }>(`/users/${user.id}/follow`);
        addToFollowing(user);
        showToast(`Đã theo dõi ${user.name}`);
        return d.followersCount;
      }, 'Không thể theo dõi.'),

    unfollowUser: (user: User) =>
      attempt(async () => {
        const d = await api.delete<{ followersCount: number }>(`/users/${user.id}/follow`);
        setFollowing((list) => list.filter((f) => f.id !== user.id));
        showToast(`Đã bỏ theo dõi ${user.name}`, 'info');
        return d.followersCount;
      }, 'Không thể bỏ theo dõi.'),

    // ===== Bạn bè =====
    friendsStatus: store.friendsStatus,
    reloadFriends: () => loadFriendsData(store),
    friends,
    friendRequests,
    sentFriendRequests,

    getUserFriends: async (userId: string): Promise<User[]> => {
      try {
        const data = await api.get<{ friends: User[] }>(`/friends/of/${userId}`);
        return data.friends;
      } catch {
        return [];
      }
    },

    sendFriendRequest: (user: User) =>
      attempt(async () => {
        const { request } = await api.post<{ request: FriendRequest }>('/friends/requests', { targetUserId: user.id });
        setSentFriendRequests((list) => [request, ...list]);
        showToast(`Đã gửi lời mời kết bạn tới ${user.name}`);
      }, 'Không thể gửi lời mời kết bạn.'),

    acceptFriendRequest: (requestId: string) =>
      attempt(async () => {
        await api.post(`/friends/requests/${requestId}/accept`);
        const request = friendRequests.find((r) => r.id === requestId);
        setFriendRequests((list) => list.filter((r) => r.id !== requestId));
        if (request) {
          setFriends((list) => [request.sender, ...list.filter((f) => f.id !== request.sender.id)]);
          addToFollowing(request.sender); // kết bạn = tự động theo dõi nhau
        }
        showToast('Đã chấp nhận lời mời kết bạn!');
      }, 'Không thể chấp nhận lời mời.'),

    rejectFriendRequest: (requestId: string) =>
      attempt(async () => {
        await api.post(`/friends/requests/${requestId}/reject`);
        setFriendRequests((list) => list.filter((r) => r.id !== requestId));
      }, 'Không thể từ chối lời mời.'),

    cancelFriendRequest: (requestId: string) =>
      attempt(async () => {
        await api.delete(`/friends/requests/${requestId}`);
        setSentFriendRequests((list) => list.filter((r) => r.id !== requestId));
      }, 'Không thể huỷ lời mời.'),

    removeFriend: (friendId: string) =>
      attempt(async () => {
        await api.delete(`/friends/${friendId}`);
        setFriends((list) => list.filter((f) => f.id !== friendId));
        showToast('Đã huỷ kết bạn', 'info');
      }, 'Không thể huỷ kết bạn.'),
  };
}
