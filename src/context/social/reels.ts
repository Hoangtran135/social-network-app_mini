import { Post } from '../../types';
import { api } from '../../utils/api';
import { SocialStore } from './store';

// PHẦN REELS (video ngắn): tải theo trang (server đã xếp theo độ phù hợp), mở một reel, đăng reel, ghi nhận lượt xem.
// Reel là một Post có kind = 'reel', nằm chung danh sách `posts` nên cảm xúc / bình luận dùng lại hàm của bài viết.

interface NewReelData {
  video: string;
  caption: string;
  privacy: 'public' | 'friends';
}

export function reelsPart({ setPosts, attempt, showToast, updatePosts }: SocialStore) {
  return {
    /** Tải một trang reel, gộp vào danh sách bài; trả về danh sách reel của trang đó (hoặc null nếu lỗi). */
    loadReels: async (skip = 0, limit = 8) => {
      const d = await api.get<{ reels: Post[] }>(`/reels?limit=${limit}&skip=${skip}`).catch(() => null);
      if (!d) return null;
      setPosts((list) => {
        const newReels = d.reels.filter((r) => !list.some((p) => p.id === r.id));
        const refreshed = list.map((p) => d.reels.find((r) => r.id === p.id) ?? p); // reel đã có thì lấy bản mới
        return [...newReels, ...refreshed];
      });
      return d.reels;
    },

    /** Lấy một reel theo id (mở thẳng từ kết quả tìm kiếm). */
    fetchReel: async (reelId: string) => {
      const d = await api.get<{ reel: Post }>(`/reels/${reelId}`).catch(() => null);
      if (d) setPosts((list) => [d.reel, ...list.filter((p) => p.id !== reelId)]);
      return d?.reel ?? null;
    },

    /** Đăng reel mới (bắt buộc có video). */
    createReel: (data: NewReelData) =>
      attempt(async () => {
        const { reel } = await api.post<{ reel: Post }>('/reels', data);
        setPosts((list) => [reel, ...list.filter((p) => p.id !== reel.id)]);
        showToast('Đã đăng Reel!');
        return reel;
      }, 'Không thể đăng Reel.'),

    /** Ghi nhận một lượt xem reel (lỗi thì bỏ qua, không làm phiền người xem). */
    viewReel: (reelId: string) =>
      api
        .post<{ viewsCount: number }>(`/reels/${reelId}/view`)
        .then((d) => updatePosts((list) => list.map((p) => (p.id === reelId ? { ...p, viewsCount: d.viewsCount } : p))))
        .catch(() => {}),
  };
}
