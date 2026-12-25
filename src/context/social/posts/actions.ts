import { Post, Privacy, ReactionType, User } from '../../../types';
import { api } from '../../../utils/api';
import type { PollInput } from '../../../utils/poll';
import { SocialStore } from '../store';

interface NewPostData {
  content: string;
  images?: string[];
  video?: string;
  privacy: Privacy;
  feeling?: string;
  location?: string;
  wallOwner?: User; // đăng lên tường của người này
  taggedUserIds?: string[];
  topics?: string[];
  poll?: PollInput;
}

/** Sửa bài: feeling / location / video = '' nghĩa là gỡ khỏi bài (bỏ trống hẳn = giữ nguyên). */
interface EditPostData {
  content: string;
  privacy: Privacy;
  feeling?: string;
  location?: string;
  images?: string[];
  video?: string;
  topics?: string[];
}

/** Đưa bài trở lại danh sách, đúng vị trí nó từng đứng trong danh sách cũ (danh sách cũ không có bài này thì thôi). */
function putBack(postId: string, oldList: Post[]) {
  return (list: Post[]) => {
    const index = oldList.findIndex((post) => post.id === postId);
    const alreadyThere = list.some((post) => post.id === postId);
    if (index === -1 || alreadyThere) return list;
    return [...list.slice(0, index), oldList[index], ...list.slice(index)];
  };
}

/**
 * Các thao tác với bài viết. Mỗi hàm gọi API qua `attempt`: lỗi thì tự hiện toast đỏ với câu báo của server.
 * Đăng / sửa / xoá / chia sẻ trả về true khi thành công, undefined khi lỗi — để nơi gọi biết có nên đóng hộp thoại không.
 * Server trả về bài viết đã cập nhật → replacePost thay bài đó trong mọi danh sách đang có trên máy.
 */
export function postActionsPart(store: SocialStore) {
  const { posts, setPosts, forYouPosts, setForYouPosts, memoryPosts, setMemoryPosts } = store;
  const { attempt, showToast, replacePost, updatePosts, setToast } = store;

  /** Gọi một API trả về { post } rồi thay bài đó trên máy; trả về bài mới. */
  const sendAndReplace = async (request: Promise<{ post: Post }>) => {
    const { post } = await request;
    replacePost(post);
    return post;
  };

  return {
    createPost: (data: NewPostData) =>
      attempt(async () => {
        const { wallOwner, ...fields } = data;
        const { post } = await api.post<{ post: Post }>('/posts', { ...fields, wallOwnerId: wallOwner?.id });
        setPosts((list) => [post, ...list]);
        // Bài của chính mình hiện ngay đầu bảng tin (bài đăng lên tường người khác chỉ hiện ở trang cá nhân)
        if (!wallOwner) setForYouPosts((list) => [post, ...list]);
        showToast(wallOwner ? `Đã đăng bài lên tường của ${wallOwner.name}!` : 'Đã đăng bài viết thành công!');
        return true;
      }, 'Không thể đăng bài viết.'),

    updatePost: (postId: string, data: EditPostData) =>
      attempt(async () => {
        await sendAndReplace(api.patch<{ post: Post }>(`/posts/${postId}`, data));
        showToast('Đã cập nhật bài viết!');
        return true;
      }, 'Không thể cập nhật bài viết.'),

    deletePost: (postId: string) =>
      attempt(async () => {
        await api.delete(`/posts/${postId}`);
        updatePosts((list) => list.filter((post) => post.id !== postId));
        showToast('Đã xoá bài viết!', 'info');
        return true;
      }, 'Không thể xoá bài viết.'),

    /** Server tự quyết định thêm / đổi / bỏ cảm xúc rồi trả bài viết mới. */
    toggleReaction: (postId: string, type: ReactionType) =>
      attempt(async () => {
        await sendAndReplace(api.post<{ post: Post }>(`/posts/${postId}/react`, { type }));
      }, 'Không thể thả cảm xúc.'),

    toggleSavePost: (postId: string) =>
      attempt(async () => {
        const post = await sendAndReplace(api.post<{ post: Post }>(`/posts/${postId}/save`));
        showToast(post.isSaved ? 'Đã lưu bài viết' : 'Đã bỏ lưu bài viết', 'info');
      }, 'Không thể lưu bài viết.'),

    togglePinPost: (postId: string) =>
      attempt(async () => {
        const post = await sendAndReplace(api.post<{ post: Post }>(`/posts/${postId}/pin`));
        showToast(post.pinned ? 'Đã ghim bài viết' : 'Đã bỏ ghim bài viết', 'info');
      }, 'Không thể ghim bài viết.'),

    /** message = lời bình của người chia sẻ (tuỳ chọn). Bài chia sẻ hiện lên đầu, bài gốc tăng số lượt chia sẻ. */
    sharePost: (postId: string, message?: string) =>
      attempt(async () => {
        const { post } = await api.post<{ post: Post }>(`/posts/${postId}/share`, message ? { message } : {});
        const addShare = (item: Post) => (item.id === postId ? { ...item, sharesCount: item.sharesCount + 1 } : item);
        setPosts((list) => [post, ...list.map(addShare)]);
        setForYouPosts((list) => [post, ...list.map(addShare)]);
        showToast('Đã chia sẻ bài viết lên trang cá nhân của bạn!');
        return true;
      }, 'Không thể chia sẻ bài viết.'),

    /** Bình chọn thăm dò (options = các chỉ số lựa chọn; mảng rỗng = rút phiếu). Server trả bài mới với số phiếu cập nhật. */
    votePoll: (postId: string, options: number[]) =>
      attempt(async () => {
        await sendAndReplace(api.post<{ post: Post }>(`/posts/${postId}/vote`, { options }));
      }, 'Không thể bình chọn.'),

    /** Chủ bài ghim một bình luận lên đầu; ghim lại đúng bình luận đang ghim = bỏ ghim. */
    pinComment: (postId: string, commentId: string) =>
      attempt(async () => {
        const post = await sendAndReplace(api.post<{ post: Post }>(`/posts/${postId}/pin-comment`, { commentId }));
        showToast(post.pinnedCommentId ? 'Đã ghim bình luận' : 'Đã bỏ ghim bình luận', 'info');
      }, 'Không thể ghim bình luận.'),

    /** Chủ bài tắt / bật bình luận. */
    toggleComments: (postId: string) =>
      attempt(async () => {
        const post = await sendAndReplace(api.post<{ post: Post }>(`/posts/${postId}/toggle-comments`));
        showToast(post.commentsDisabled ? 'Đã tắt bình luận cho bài viết' : 'Đã bật lại bình luận', 'info');
      }, 'Không thể thay đổi cài đặt bình luận.'),

    /**
     * Ẩn bài khỏi bảng tin; toast có nút "Hoàn tác" đưa bài trở lại đúng vị trí cũ.
     * notInterestedIn = nhãn chủ đề: báo "không quan tâm chủ đề này" (tín hiệu âm mạnh hơn) thay vì chỉ ẩn một bài.
     */
    hidePost: (postId: string, notInterestedIn?: string) =>
      attempt(async () => {
        if (notInterestedIn) await api.post('/signals', { events: [{ postId, type: 'not_interested' }] });
        else await api.post(`/posts/${postId}/hide`);
        updatePosts((list) => list.filter((post) => post.id !== postId));

        const undo = () =>
          attempt(async () => {
            await api.delete(`/posts/${postId}/hide`);
            // `posts`, `forYouPosts`, `memoryPosts` ở đây vẫn là danh sách lúc CHƯA ẩn bài
            setPosts(putBack(postId, posts));
            setForYouPosts(putBack(postId, forYouPosts));
            setMemoryPosts(putBack(postId, memoryPosts));
            setToast(null);
          }, 'Không thể hoàn tác.');

        const message = notInterestedIn
          ? `Đã ẩn bài viết. Bạn sẽ ít thấy chủ đề ${notInterestedIn} hơn.`
          : 'Đã ẩn bài viết. Bạn sẽ ít thấy những bài như vậy hơn.';
        showToast(message, 'info', { label: 'Hoàn tác', onClick: undo });
      }, 'Không thể ẩn bài viết.'),
  };
}
