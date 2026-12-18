import { useEffect, useState } from 'react';
import { useSocial } from '../../context/SocialContext';
import { User } from '../../types';
import { api } from '../../utils/api';

/**
 * Danh sách gợi ý kết bạn (tối đa 24 người). Tự tải lại mỗi khi số bạn bè / số lời mời đã gửi thay đổi,
 * để người vừa kết bạn / vừa được mời biến khỏi danh sách gợi ý.
 */
export function useFriendSuggestions() {
  const { friends, sentFriendRequests } = useSocial();
  const [users, setUsers] = useState<User[]>([]);
  const [failed, setFailed] = useState(false);

  const load = () => {
    setFailed(false);
    api
      .get<{ users: User[] }>('/friends/suggestions?limit=24')
      .then((data) => setUsers(data.users))
      .catch(() => setFailed(true));
  };

  useEffect(() => {
    load();
  }, [friends.length, sentFriendRequests.length]);

  return { users, failed, reload: load };
}

export type FriendSuggestions = ReturnType<typeof useFriendSuggestions>;
