import { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { User } from '../../types';
import { api } from '../../utils/api';

export interface FollowStats {
  followersCount: number; // số người theo dõi người này
  followingCount: number; // số người mà người này đang theo dõi
}

/**
 * Tải dữ liệu cho trang cá nhân của người có mã `id`:
 * - user: hồ sơ. undefined = đang tải, null = không tìm thấy (hoặc bị chặn).
 * - userFriends: bạn bè của người đó.
 * - stats: số người theo dõi / đang theo dõi.
 * Trang của chính mình thì dùng luôn dữ liệu đã có sẵn (tự cập nhật khi sửa hồ sơ / kết bạn), không tải lại.
 *
 * Biến `cancelled`: nếu chuyển sang trang người khác khi dữ liệu của người cũ chưa về,
 * kết quả cũ sẽ bị bỏ qua để không hiện nhầm thông tin.
 */
export function useProfileData(id: string | undefined) {
  const { currentUser } = useAuth();
  const { friends, getUserFriends } = useSocial();
  const isMe = id === currentUser?.id;
  const [user, setUser] = useState<User | null | undefined>(undefined);
  const [userFriends, setUserFriends] = useState<User[]>([]);
  const [stats, setStats] = useState<FollowStats | null>(null);

  // Người khác: tải hồ sơ và bạn bè của họ (chỉ tải lại khi đổi người xem)
  useEffect(() => {
    if (!id || isMe) return;
    let cancelled = false;
    setUser(undefined);
    setUserFriends([]);
    const loadUser = async () => {
      try {
        const data = await api.get<{ user: User }>(`/users/${id}`);
        if (!cancelled) setUser(data.user);
      } catch {
        if (!cancelled) setUser(null);
      }
    };
    const loadFriends = async () => {
      const list = await getUserFriends(id); // lỗi thì getUserFriends tự trả về []
      if (!cancelled) setUserFriends(list);
    };
    loadUser();
    loadFriends();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi hồ sơ; hàm lấy từ useSocial() được tạo mới mỗi lần render, đưa vào sẽ tải lại liên tục
  }, [id, isMe]);

  // Số người theo dõi / đang theo dõi (cả trang của mình)
  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    setStats(null);
    const loadStats = async () => {
      try {
        const data = await api.get<FollowStats>(`/users/${id}/follow-stats`);
        if (!cancelled) setStats(data);
      } catch {
        // không tải được thì chỉ không hiện dòng số liệu này
      }
    };
    loadStats();
    return () => {
      cancelled = true;
    };
  }, [id]);

  // Trang của mình: dùng luôn dữ liệu đã có
  useEffect(() => {
    if (!isMe) return;
    setUser(currentUser);
    setUserFriends(friends);
  }, [isMe, currentUser, friends]);

  /** Sau khi bấm Theo dõi / Bỏ theo dõi, server trả về số người theo dõi mới. */
  const setFollowersCount = (count: number) => {
    setStats((old) => ({ followingCount: old?.followingCount ?? 0, followersCount: count }));
  };

  return { user, userFriends, stats, isMe, setFollowersCount };
}
