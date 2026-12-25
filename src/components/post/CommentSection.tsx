import React, { useEffect, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { Post } from '../../types';
import { CommentForm } from './comments/CommentForm';
import { CommentItem } from './comments/CommentItem';
import { CommentSort, sortTopLevelComments } from './comments/sortComments';
import { useScrollToComment } from './comments/useScrollToComment';

// Khung bình luận bên dưới một bài viết: ô viết bình luận và danh sách bình luận 2 cấp
// (bình luận gốc, bên dưới là các câu trả lời của nó). Các phần con nằm trong thư mục comments/.
// Người quản lý bài (canManage) được ghim 1 bình luận gốc lên đầu và được xoá bình luận của người khác.

interface CommentSectionProps {
  post: Post;
  canManage: boolean;
  focusCommentId?: string;
}

export const CommentSection: React.FC<CommentSectionProps> = ({ post, canManage, focusCommentId }) => {
  const { currentUser } = useAuth();
  const { comments, fetchComments, friends } = useSocial();
  const [sort, setSort] = useState<CommentSort>('relevant');
  const disabled = !!post.commentsDisabled; // chủ bài đã tắt bình luận
  const allComments = comments[post.id] || [];

  // Tải bình luận khi khung bình luận được mở
  useEffect(() => {
    fetchComments(post.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi bài; hàm lấy từ useSocial() được tạo mới mỗi lần render, đưa vào sẽ tải lại liên tục
  }, [post.id]);

  useScrollToComment(focusCommentId, allComments);

  const topLevel = sortTopLevelComments(allComments, sort, {
    viewerId: currentUser?.id,
    postAuthorId: post.author.id,
    friendIds: new Set(friends.map((friend) => friend.id)),
    pinnedCommentId: post.pinnedCommentId,
  });
  const repliesOf = (commentId: string) => allComments.filter((comment) => comment.parentId === commentId);

  return (
    <div className="px-3 sm:px-5 py-3 bg-slate-50 border-t border-slate-100 space-y-3 rounded-b-2xl">
      {disabled ? (
        <p className="text-center text-xs text-slate-500 bg-white rounded-xl border border-slate-200 py-2.5">
          🔕 Chủ bài viết đã tắt bình luận.
        </p>
      ) : (
        <CommentForm postId={post.id} />
      )}

      {topLevel.length > 1 && (
        <div className="flex justify-end">
          <select
            value={sort}
            onChange={(e) => setSort(e.target.value as CommentSort)}
            aria-label="Sắp xếp bình luận"
            className="text-[11px] font-semibold text-slate-600 bg-white border border-slate-200 rounded-lg px-2 py-1"
          >
            <option value="relevant">Phù hợp nhất</option>
            <option value="oldest">Cũ nhất</option>
            <option value="newest">Mới nhất</option>
            <option value="top">Nổi bật</option>
          </select>
        </div>
      )}
      {topLevel.length === 0 && !disabled && (
        <p className="text-center text-xs text-slate-400 py-2">Chưa có bình luận nào. Hãy là người đầu tiên bình luận!</p>
      )}

      {topLevel.map((comment) => (
        <CommentItem
          key={comment.id}
          comment={comment}
          postId={post.id}
          canReply={!disabled}
          isPinned={comment.id === post.pinnedCommentId}
          canManage={canManage}
        >
          {repliesOf(comment.id).map((reply) => (
            <CommentItem key={reply.id} comment={reply} postId={post.id} level={2} canReply={!disabled} canManage={canManage}>
              {repliesOf(reply.id).map((subReply) => (
                <CommentItem key={subReply.id} comment={subReply} postId={post.id} level={3} canReply={!disabled} canManage={canManage} />
              ))}
            </CommentItem>
          ))}
        </CommentItem>
      ))}
    </div>
  );
};
