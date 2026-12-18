import { Post } from '../../types';
import { api } from '../../utils/api';
import type { PollInput } from '../../utils/poll';
import { SocialStore } from './store';

// PHẦN NHÓM & TRANG (fanpage): đăng bài vào nhóm và trang, tải bài chờ duyệt, quản trị viên ghim / xoá / duyệt bài, báo cáo bài trong nhóm.
// Bài của nhóm / trang nằm chung danh sách `posts` với bảng tin nhưng chỉ hiện ở trang nhóm / trang tương ứng.

interface GroupPostData {
  content: string;
  images?: string[];
  video?: string;
  feeling?: string;
  location?: string;
  poll?: PollInput;
  topics?: string[];
  announcement?: boolean; // bài thông báo của quản trị viên (luôn đứng đầu)
}

interface PagePostData {
  content: string;
  images?: string[];
  video?: string;
  feeling?: string;
  location?: string;
  topics?: string[];
  poll?: PollInput;
}

export function communityPart({ attempt, showToast, mergePosts, replacePost, updatePosts }: SocialStore) {
  const removePost = (postId: string) => updatePosts((list) => list.filter((p) => p.id !== postId));

  return {
    // ===== Trang (fanpage) =====

    /** Đăng bài với tư cách trang (chủ trang / quản trị viên). */
    createPagePost: (pageId: string, data: PagePostData) =>
      attempt(async () => {
        const { post } = await api.post<{ post: Post }>(`/pages/${pageId}/posts`, data);
        mergePosts([post]);
        showToast('Đã đăng bài lên trang!');
        return post;
      }, 'Không thể đăng bài lên trang.'),

    /** Quản trị viên xoá một bài của trang. */
    deletePagePost: (pageId: string, postId: string) =>
      attempt(async () => {
        await api.delete(`/pages/${pageId}/posts/${postId}`);
        removePost(postId);
        showToast('Đã xoá bài viết khỏi trang.', 'info');
      }, 'Không thể xoá bài viết khỏi trang.'),

    // ===== Nhóm =====

    /** Tải các bài đang chờ duyệt của nhóm (quản trị viên: tất cả; thành viên: chỉ bài của mình). Bài đã duyệt thì tải bằng usePostPages. */
    loadPendingGroupPosts: async (groupId: string) => {
      try {
        const data = await api.get<{ posts: Post[] }>(`/groups/${groupId}/posts?status=pending&limit=50`);
        mergePosts(data.posts);
      } catch {
        // lỗi thì không hiện bài chờ duyệt
      }
    },

    /** Đăng bài vào nhóm. Nhóm bật duyệt bài thì bài ở trạng thái chờ duyệt. */
    createGroupPost: (groupId: string, data: GroupPostData) =>
      attempt(async () => {
        const { post } = await api.post<{ post: Post }>(`/groups/${groupId}/posts`, data);
        mergePosts([post]);
        showToast(post.groupStatus === 'pending' ? 'Bài viết đã được gửi và đang chờ quản trị viên duyệt.' : 'Đã đăng bài vào nhóm!');
        return post;
      }, 'Không thể đăng bài vào nhóm.'),

    /** Quản trị viên xoá bài của người khác khỏi nhóm. */
    deleteGroupPost: (groupId: string, postId: string) =>
      attempt(async () => {
        await api.delete(`/groups/${groupId}/posts/${postId}`);
        removePost(postId);
        showToast('Đã xoá bài viết khỏi nhóm.', 'info');
      }, 'Không thể xoá bài viết khỏi nhóm.'),

    /** Quản trị viên duyệt / từ chối bài chờ duyệt. */
    moderateGroupPost: (groupId: string, postId: string, action: 'approve' | 'reject') =>
      attempt(async () => {
        const res = await api.post<{ post?: Post }>(`/groups/${groupId}/posts/${postId}/${action}`);
        if (action === 'approve' && res.post) replacePost(res.post);
        else removePost(postId);
        if (action === 'approve') showToast('Đã duyệt bài viết.', 'success');
        else showToast('Đã từ chối bài viết.', 'info');
        return true;
      }, 'Không thể xử lý bài viết.'),

    /** Báo cáo một bài trong nhóm cho quản trị viên. */
    reportGroupPost: (groupId: string, postId: string, reason: string) =>
      attempt(async () => {
        await api.post(`/groups/${groupId}/posts/${postId}/report`, { reason });
        showToast('Đã gửi báo cáo cho quản trị viên nhóm. Cảm ơn bạn!');
        return true;
      }, 'Không thể gửi báo cáo.'),

    // ===== Dùng chung =====

    /** Quản trị viên ghim / bỏ ghim một bài của nhóm hoặc trang (bài ghim luôn đứng đầu). */
    togglePinCommunityPost: (post: Post) =>
      attempt(async () => {
        const path = post.groupId ? `/groups/${post.groupId}/posts/${post.id}/pin` : `/pages/${post.pageId}/posts/${post.id}/pin`;
        const { post: fresh } = await api.post<{ post: Post }>(path);
        replacePost(fresh);
        showToast(fresh.pinned ? 'Đã ghim bài viết.' : 'Đã bỏ ghim bài viết.');
      }, 'Không thể ghim bài viết.'),
  };
}
