import { Post } from '../../../types';
import { api } from '../../../utils/api';
import { SocialStore } from '../store';

/** Số bài tải mỗi lần. */
export const POSTS_PAGE = 20;

/** Thêm các bài mới vào cuối danh sách, bỏ những bài đã có (không trùng lặp). */
function appendNew(list: Post[], newPosts: Post[]) {
  const fresh = newPosts.filter((post) => !list.some((item) => item.id === post.id));
  return [...list, ...fresh];
}

/** Các danh sách bài và hàm tải bài. */
export function postLoadingPart(store: SocialStore) {
  const { posts, forYouPosts, setForYouPosts, setForYouStatus, setHasMoreForYou } = store;
  const { memoryPosts, setMemoryPosts, mergePosts } = store;

  return {
    /** Mọi bài đã tải về máy, KHÔNG theo thứ tự: nơi nào dùng thì tự lọc và sắp xếp. */
    posts,
    memoryPosts,
    forYouPosts,
    forYouStatus: store.forYouStatus,
    hasMoreForYou: store.hasMoreForYou,

    /** Tải bảng tin trang chủ (server đã trộn và xếp hạng). reset = tải lại từ đầu; không thì nối thêm trang kế. */
    loadForYou: async (reset = false) => {
      const skip = reset ? 0 : forYouPosts.length;
      if (reset) setForYouStatus('loading');
      try {
        const data = await api.get<{ posts: Post[]; hasMore: boolean }>(`/posts/recommended?limit=20&skip=${skip}`);
        setForYouPosts((list) => (reset ? data.posts : appendNew(list, data.posts)));
        setHasMoreForYou(data.hasMore);
        setForYouStatus('ready');
      } catch {
        if (reset) setForYouStatus('error'); // tải thêm bị lỗi thì giữ nguyên những bài đang có
      }
    },

    /** Tải một trang của API trả về { posts, total }, bắt đầu từ bài thứ `skip` (dùng qua hooks/usePostPages.ts). Lỗi → null. */
    loadPostPage: async (path: string, skip: number) => {
      const separator = path.includes('?') ? '&' : '?';
      try {
        const data = await api.get<{ posts: Post[]; total: number }>(`${path}${separator}limit=${POSTS_PAGE}&skip=${skip}`);
        mergePosts(data.posts);
        return { count: data.posts.length, total: data.total };
      } catch {
        return null;
      }
    },

    loadMemoryPosts: async () => {
      try {
        const data = await api.get<{ posts: Post[] }>('/posts/memories');
        setMemoryPosts(data.posts);
      } catch {
        // không tải được thì trang Kỷ niệm hiện trống
      }
    },

    /** Lấy một bài (khi mở từ thông báo mà bài chưa có trong bảng tin). Không lấy được → null. */
    fetchPostById: async (postId: string) => {
      try {
        const data = await api.get<{ post: Post }>(`/posts/${postId}`);
        mergePosts([data.post]);
        return data.post;
      } catch {
        return null;
      }
    },
  };
}
