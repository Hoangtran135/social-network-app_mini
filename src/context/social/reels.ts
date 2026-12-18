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

export function reelsPart({ mergePosts, attempt, showToast, updatePosts }: SocialStore) {
  return {
    /** Tải một trang reel, gộp vào danh sách bài; trả về danh sách reel của trang đó (hoặc null nếu lỗi). */
    loadReels: async (skip = 0, limit = 8) => {
      try {
        const data = await api.get<{ reels: Post[] }>(`/reels?limit=${limit}&skip=${skip}`);
        mergePosts(data.reels);
        return data.reels;
      } catch {
        return null;
      }
    },

    /** Lấy một reel theo id (mở thẳng từ kết quả tìm kiếm). */
    fetchReel: async (reelId: string) => {
      try {
        const data = await api.get<{ reel: Post }>(`/reels/${reelId}`);
        mergePosts([data.reel]);
        return data.reel;
      } catch {
        return null;
      }
    },

    /** Đăng reel mới (bắt buộc có video). */
    createReel: (data: NewReelData) =>
      attempt(async () => {
        const { reel } = await api.post<{ reel: Post }>('/reels', data);
        mergePosts([reel]);
        showToast('Đã đăng Reel!');
        return reel;
      }, 'Không thể đăng Reel.'),

    /** Ghi nhận một lượt xem reel (lỗi thì bỏ qua, không làm phiền người xem). */
    viewReel: async (reelId: string) => {
      try {
        const data = await api.post<{ viewsCount: number }>(`/reels/${reelId}/view`);
        updatePosts((list) => list.map((p) => (p.id === reelId ? { ...p, viewsCount: data.viewsCount } : p)));
      } catch {
        // lỗi thì bỏ qua, không làm phiền người xem
      }
    },
  };
}
