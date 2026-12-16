import { Post, Privacy, ReactionType, User } from '../../types';
import { api } from '../../utils/api';
import type { PollInput } from '../../utils/poll';
import { SocialStore } from './store';

// PHẦN BÀI VIẾT: bảng tin (cuộn vô hạn), "Dành cho bạn", hashtag, Kỷ niệm;
// đăng / sửa / xoá / thả cảm xúc / lưu / ghim / chia sẻ / ẩn bài, bình chọn thăm dò, ghim bình luận, tắt bình luận.

export const POSTS_PAGE = 20;

interface NewPostData {
  content: string;
  images?: string[];
  video?: string;
  privacy: Privacy;
  feeling?: string;
  location?: string;
  wallOwner?: User;
  taggedUserIds?: string[];
  topics?: string[];
  poll?: PollInput;
}

interface EditPostData {
  content: string;
  privacy: Privacy;
  feeling?: string;
  location?: string;
  images?: string[];
  video?: string;
  topics?: string[];
}

/** Tải trang bảng tin đầu tiên (cũng dùng cho nút "Thử lại" khi lỗi). */
export function loadFirstPosts({ setPostsStatus, setPosts, setHasMorePosts }: SocialStore) {
  setPostsStatus('loading');
  return api
    .get<{ posts: Post[] }>(`/posts?limit=${POSTS_PAGE}`)
    .then((d) => {
      setPosts(d.posts);
      setHasMorePosts(d.posts.length === POSTS_PAGE);
      setPostsStatus('ready');
    })
    .catch(() => setPostsStatus('error'));
}

export function postsPart(store: SocialStore) {
  const { posts, setPosts, hasMorePosts, setHasMorePosts, isLoadingMorePosts, setIsLoadingMorePosts } = store;
  const { forYouPosts, setForYouPosts, setForYouStatus, setHasMoreForYou, setTagPosts, setMemoryPosts } = store;
  const { attempt, showToast, replacePost, updatePosts, setToast } = store;

  return {
    posts,
    memoryPosts: store.memoryPosts,
    tagPosts: store.tagPosts,
    forYouPosts,
    forYouStatus: store.forYouStatus,
    hasMoreForYou: store.hasMoreForYou,
    postsStatus: store.postsStatus,
    reloadPosts: () => loadFirstPosts(store),
    hasMorePosts,
    isLoadingMorePosts,

    /** Tải bảng tin "Dành cho bạn" (xếp theo sở thích). reset = tải lại từ đầu; không thì nối thêm trang kế. */
    loadForYou: async (reset = false) => {
      const skip = reset ? 0 : forYouPosts.length;
      if (reset) setForYouStatus('loading');
      try {
        const d = await api.get<{ posts: Post[]; hasMore: boolean }>(`/posts/recommended?limit=20&skip=${skip}`);
        setForYouPosts((list) => (reset ? d.posts : [...list, ...d.posts.filter((p) => !list.some((x) => x.id === p.id))]));
        setHasMoreForYou(d.hasMore);
        setForYouStatus('ready');
      } catch {
        if (reset) setForYouStatus('error');
      }
    },

    /** Cuộn vô hạn: tải trang bài viết tiếp theo, bỏ qua số bài bảng tin đã có (không đếm bài nhóm / reel cùng nằm trong danh sách vì server không tính chúng vào bảng tin). */
    loadMorePosts: async () => {
      if (isLoadingMorePosts || !hasMorePosts) return;
      setIsLoadingMorePosts(true);
      const feedCount = posts.filter((p) => !p.groupId && !p.kind).length;
      const d = await api.get<{ posts: Post[] }>(`/posts?limit=${POSTS_PAGE}&skip=${feedCount}`).catch(() => null);
      if (d) {
        setPosts((list) => [...list, ...d.posts.filter((p) => !list.some((x) => x.id === p.id))]);
        setHasMorePosts(d.posts.length === POSTS_PAGE);
      }
      setIsLoadingMorePosts(false);
    },

    /** Tải các bài có #hashtag (mới nhất trước) cho trang /hashtag/:tag. */
    loadTagPosts: (tag: string) =>
      api
        .get<{ posts: Post[] }>(`/posts?tag=${encodeURIComponent(tag)}&limit=50`)
        .then((d) => setTagPosts(d.posts))
        .catch(() => setTagPosts([])),

    loadMemoryPosts: () =>
      api
        .get<{ posts: Post[] }>('/posts/memories')
        .then((d) => setMemoryPosts(d.posts))
        .catch(() => {}),

    /** Lấy một bài (khi mở từ thông báo mà bài chưa có trong bảng tin). */
    fetchPostById: async (postId: string) => {
      const d = await api.get<{ post: Post }>(`/posts/${postId}`).catch(() => null);
      if (d) setPosts((list) => [d.post, ...list.filter((p) => p.id !== postId)]);
      return d?.post ?? null;
    },

    createPost: (data: NewPostData) =>
      attempt(async () => {
        const { wallOwner, ...fields } = data;
        const { post } = await api.post<{ post: Post }>('/posts', { ...fields, wallOwnerId: wallOwner?.id });
        setPosts((list) => [post, ...list]);
        showToast(wallOwner ? `Đã đăng bài lên tường của ${wallOwner.name}!` : 'Đã đăng bài viết thành công!');
      }, 'Không thể đăng bài viết.'),

    updatePost: (postId: string, data: EditPostData) =>
      attempt(async () => {
        replacePost((await api.patch<{ post: Post }>(`/posts/${postId}`, data)).post);
        showToast('Đã cập nhật bài viết!');
      }, 'Không thể cập nhật bài viết.'),

    deletePost: (postId: string) =>
      attempt(async () => {
        await api.delete(`/posts/${postId}`);
        updatePosts((list) => list.filter((p) => p.id !== postId));
        showToast('Đã xoá bài viết!', 'info');
      }, 'Không thể xoá bài viết.'),

    /** Server tự quyết định thêm / đổi / bỏ cảm xúc rồi trả bài viết mới. */
    toggleReaction: (postId: string, type: ReactionType) =>
      attempt(async () => replacePost((await api.post<{ post: Post }>(`/posts/${postId}/react`, { type })).post), 'Không thể thả cảm xúc.'),

    toggleSavePost: (postId: string) =>
      attempt(async () => {
        const { post } = await api.post<{ post: Post }>(`/posts/${postId}/save`);
        replacePost(post);
        showToast(post.isSaved ? 'Đã lưu bài viết' : 'Đã bỏ lưu bài viết', 'info');
      }, 'Không thể lưu bài viết.'),

    togglePinPost: (postId: string) =>
      attempt(async () => {
        const { post } = await api.post<{ post: Post }>(`/posts/${postId}/pin`);
        replacePost(post);
        showToast(post.pinned ? 'Đã ghim bài viết' : 'Đã bỏ ghim bài viết', 'info');
      }, 'Không thể ghim bài viết.'),

    /** message = lời bình của người chia sẻ (tuỳ chọn). */
    sharePost: (postId: string, message?: string) =>
      attempt(async () => {
        const { post } = await api.post<{ post: Post }>(`/posts/${postId}/share`, message ? { message } : {});
        setPosts((list) => [post, ...list.map((p) => (p.id === postId ? { ...p, sharesCount: p.sharesCount + 1 } : p))]);
        showToast('Đã chia sẻ bài viết lên trang cá nhân của bạn!');
      }, 'Không thể chia sẻ bài viết.'),

    /** Bình chọn thăm dò (options = các chỉ số lựa chọn; mảng rỗng = rút phiếu). Server trả bài mới với số phiếu cập nhật. */
    votePoll: (postId: string, options: number[]) =>
      attempt(async () => {
        replacePost((await api.post<{ post: Post }>(`/posts/${postId}/vote`, { options })).post);
      }, 'Không thể bình chọn.'),

    /** Chủ bài ghim một bình luận lên đầu; ghim lại đúng bình luận đang ghim = bỏ ghim. */
    pinComment: (postId: string, commentId: string) =>
      attempt(async () => {
        const { post } = await api.post<{ post: Post }>(`/posts/${postId}/pin-comment`, { commentId });
        replacePost(post);
        showToast(post.pinnedCommentId ? 'Đã ghim bình luận' : 'Đã bỏ ghim bình luận', 'info');
      }, 'Không thể ghim bình luận.'),

    /** Chủ bài tắt / bật bình luận. */
    toggleComments: (postId: string) =>
      attempt(async () => {
        const { post } = await api.post<{ post: Post }>(`/posts/${postId}/toggle-comments`);
        replacePost(post);
        showToast(post.commentsDisabled ? 'Đã tắt bình luận cho bài viết' : 'Đã bật lại bình luận', 'info');
      }, 'Không thể thay đổi cài đặt bình luận.'),

    /**
     * Ẩn bài khỏi bảng tin; toast có nút "Hoàn tác" đưa bài trở lại đúng vị trí cũ.
     * notInterestedIn = nhãn chủ đề: báo "không quan tâm chủ đề này" (tín hiệu âm mạnh hơn) thay vì chỉ ẩn một bài.
     */
    hidePost: (postId: string, notInterestedIn?: string) =>
      attempt(async () => {
        const index = posts.findIndex((p) => p.id === postId);
        const hidden = posts[index];
        if (notInterestedIn) await api.post('/signals', { events: [{ postId, type: 'not_interested' }] });
        else await api.post(`/posts/${postId}/hide`);
        updatePosts((list) => list.filter((p) => p.id !== postId));
        const message = notInterestedIn ? `Đã ẩn bài viết. Bạn sẽ ít thấy chủ đề ${notInterestedIn} hơn.` : 'Đã ẩn bài viết. Bạn sẽ ít thấy những bài như vậy hơn.';
        showToast(message, 'info', {
          label: 'Hoàn tác',
          onClick: async () => {
            await api.delete(`/posts/${postId}/hide`).catch(() => {});
            if (hidden) setPosts((list) => [...list.slice(0, index), hidden, ...list.slice(index)]);
            setToast(null);
          },
        });
      }, 'Không thể ẩn bài viết.'),
  };
}
