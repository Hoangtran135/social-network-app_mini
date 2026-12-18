import { Post } from '../../../types';
import { api } from '../../../utils/api';
import { SocialStore } from '../store';

/** Số bài tải mỗi lần. */
export const POSTS_PAGE = 20;

/** Tải trang bảng tin đầu tiên (cũng dùng cho nút "Thử lại" khi lỗi). */
export async function loadFirstPosts({ setPostsStatus, mergePosts, setFeedOldest, setHasMorePosts }: SocialStore) {
  setPostsStatus('loading');
  try {
    const data = await api.get<{ posts: Post[] }>(`/posts?limit=${POSTS_PAGE}`);
    // Gộp chứ không thay cả danh sách: mở thẳng /post/:id thì bài đó có thể đã tải xong trước bảng tin
    mergePosts(data.posts);
    setFeedOldest(data.posts.at(-1)?.createdAt ?? '');
    setHasMorePosts(data.posts.length === POSTS_PAGE); // trang đủ 20 bài thì có thể còn bài cũ hơn
    setPostsStatus('ready');
  } catch {
    setPostsStatus('error');
  }
}

/** Thêm các bài mới vào cuối danh sách, bỏ những bài đã có (không trùng lặp). */
function appendNew(list: Post[], newPosts: Post[]) {
  const fresh = newPosts.filter((post) => !list.some((item) => item.id === post.id));
  return [...list, ...fresh];
}

/** Các danh sách bài và hàm tải bài. */
export function postLoadingPart(store: SocialStore) {
  const { posts, postsStatus, hasMorePosts, setHasMorePosts, isLoadingMorePosts, setIsLoadingMorePosts } = store;
  const { feedOldest, setFeedOldest, forYouPosts, setForYouPosts, setForYouStatus, setHasMoreForYou } = store;
  const { memoryPosts, setMemoryPosts, mergePosts } = store;

  /** Bài cũ hơn chỗ bảng tin đã tải tới (vd vừa xem ở trang cá nhân của ai đó) thì chưa tới lượt hiện ở bảng tin. */
  const isBeyondFeed = (post: Post) => hasMorePosts && post.createdAt < feedOldest; // thời gian dạng ISO nên so sánh chuỗi là đúng thứ tự

  return {
    /** Mọi bài đã tải về máy, KHÔNG theo thứ tự: nơi nào dùng thì tự lọc và sắp xếp. */
    posts,
    /** Bài của bảng tin: bỏ bài nhóm, reel và bài chưa tới lượt. */
    feedPosts: posts.filter((post) => !post.groupId && !post.kind && !isBeyondFeed(post)),
    memoryPosts,
    forYouPosts,
    forYouStatus: store.forYouStatus,
    hasMoreForYou: store.hasMoreForYou,
    postsStatus,
    reloadPosts: () => loadFirstPosts(store),
    hasMorePosts,
    isLoadingMorePosts,

    /** Tải bảng tin "Dành cho bạn" (xếp theo sở thích). reset = tải lại từ đầu; không thì nối thêm trang kế. */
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

    /** Cuộn vô hạn: tải các bài cũ hơn bài cuối cùng của bảng tin. */
    loadMorePosts: async () => {
      if (postsStatus !== 'ready' || isLoadingMorePosts || !hasMorePosts) return;
      setIsLoadingMorePosts(true);
      try {
        const data = await api.get<{ posts: Post[] }>(`/posts?limit=${POSTS_PAGE}&before=${feedOldest}`);
        mergePosts(data.posts);
        setFeedOldest(data.posts.at(-1)?.createdAt ?? feedOldest);
        setHasMorePosts(data.posts.length === POSTS_PAGE);
      } catch {
        // lỗi mạng: bỏ qua, lần cuộn sau sẽ thử lại
      }
      setIsLoadingMorePosts(false);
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
