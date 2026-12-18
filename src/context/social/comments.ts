import { Comment, ReactionType } from '../../types';
import { api } from '../../utils/api';
import { SocialStore } from './store';

// PHẦN BÌNH LUẬN: tải (mỗi bài chỉ tải 1 lần, sau đó cập nhật qua realtime), thêm / trả lời, sửa, xoá, thả cảm xúc.

interface NewCommentData {
  content: string;
  image?: string;
  parentId?: string; // có giá trị = trả lời một bình luận khác
  taggedUserIds?: string[];
}

export function commentsPart({ comments, setComments, attempt, changeCommentsCount, removeComment }: SocialStore) {
  /** Thay một bình luận trong danh sách bình luận của bài. */
  const replaceComment = (postId: string, comment: Comment) =>
    setComments((prev) => ({ ...prev, [postId]: prev[postId].map((c) => (c.id === comment.id ? comment : c)) }));

  return {
    comments,

    /** Tải bình luận của một bài (chỉ tải 1 lần; bình luận mới sau đó đến qua realtime). */
    fetchComments: async (postId: string) => {
      if (comments[postId]) return;
      try {
        const data = await api.get<{ comments: Comment[] }>(`/comments?postId=${postId}`);
        setComments((prev) => ({ ...prev, [postId]: data.comments }));
      } catch {
        // lỗi thì chưa có bình luận, lần mở sau sẽ tải lại
      }
    },

    /** Gửi bình luận / câu trả lời. Trả về true nếu thành công (nơi gọi dựa vào đó để giữ lại nội dung khi lỗi). */
    addComment: (postId: string, data: NewCommentData) =>
      attempt(async () => {
        const { comment } = await api.post<{ comment: Comment }>('/comments', { postId, ...data });
        setComments((prev) => ({ ...prev, [postId]: [...(prev[postId] || []), comment] }));
        changeCommentsCount(postId, 1);
        return true;
      }, 'Không thể gửi bình luận.'),

    /** Xoá bình luận; server xoá luôn các câu trả lời của nó và cho biết tổng số đã xoá. */
    deleteComment: (postId: string, commentId: string) =>
      attempt(async () => {
        const { removedCount } = await api.delete<{ removedCount: number }>(`/comments/${commentId}`);
        removeComment(postId, commentId, removedCount);
      }, 'Không thể xoá bình luận.'),

    /** Thả / đổi / bỏ cảm xúc bình luận (cùng loại với cảm xúc hiện tại thì bỏ). */
    reactToComment: (postId: string, commentId: string, type: ReactionType) =>
      attempt(async () => {
        const { comment } = await api.post<{ comment: Comment }>(`/comments/${commentId}/react`, { type });
        replaceComment(postId, comment);
      }, 'Không thể thả cảm xúc.'),

    /** Sửa nội dung bình luận của mình. Trả về true nếu thành công. */
    editComment: (postId: string, commentId: string, content: string) =>
      attempt(async () => {
        const { comment } = await api.patch<{ comment: Comment }>(`/comments/${commentId}`, { content });
        replaceComment(postId, comment);
        return true;
      }, 'Không thể sửa bình luận.'),
  };
}
