import { Comment, ReactionType } from '../../../types';
import { commentRelevance } from '../../../utils/commentRanking';

// Sắp xếp các bình luận GỐC (không tính câu trả lời). Bình luận được ghim luôn đứng đầu.

export type CommentSort = 'relevant' | 'oldest' | 'newest' | 'top';

/** Các cảm xúc của một bình luận. Dữ liệu cũ chỉ có danh sách "likes" thì coi như toàn bộ là "Thích". */
export function reactionsOf(comment: Comment) {
  if (comment.reactions) return comment.reactions;
  return comment.likes.map((userId) => ({ type: 'like' as ReactionType, userId }));
}

interface SortContext {
  viewerId?: string;
  postAuthorId: string;
  friendIds: Set<string>;
  pinnedCommentId?: string;
}

function timeOf(comment: Comment) {
  return new Date(comment.createdAt).getTime();
}

export function sortTopLevelComments(allComments: Comment[], sort: CommentSort, context: SortContext): Comment[] {
  const replyCount = (comment: Comment) => allComments.filter((item) => item.parentId === comment.id).length;
  const relevance = (comment: Comment) =>
    commentRelevance(
      { authorId: comment.author.id, reactions: reactionsOf(comment).length, replies: replyCount(comment) },
      { viewerId: context.viewerId, postAuthorId: context.postAuthorId, friendIds: context.friendIds }
    );

  /** Số âm: a đứng trước b. Bằng điểm thì bình luận cũ hơn đứng trước. */
  const compare = (a: Comment, b: Comment) => {
    if (sort === 'oldest') return timeOf(a) - timeOf(b);
    if (sort === 'newest') return timeOf(b) - timeOf(a);
    const scoreA = sort === 'top' ? reactionsOf(a).length : relevance(a);
    const scoreB = sort === 'top' ? reactionsOf(b).length : relevance(b);
    if (scoreA !== scoreB) return scoreB - scoreA;
    return timeOf(a) - timeOf(b);
  };

  const sorted = allComments.filter((comment) => !comment.parentId).sort(compare);
  const pinned = sorted.filter((comment) => comment.id === context.pinnedCommentId);
  const others = sorted.filter((comment) => comment.id !== context.pinnedCommentId);
  return [...pinned, ...others];
}
