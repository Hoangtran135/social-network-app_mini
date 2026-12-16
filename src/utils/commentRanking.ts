// Cách xếp bình luận "Phù hợp nhất" (mặc định): bình luận càng đáng đọc với người xem càng lên trên.
// Điểm của một bình luận gốc:
//   • bình luận của chính mình ...... +5  (vừa viết xong là thấy ngay ở trên)
//   • bình luận của chủ bài viết .... +3
//   • bình luận của bạn bè .......... +2
//   • mỗi cảm xúc ................... +1
//   • mỗi câu trả lời ............... +2  (bình luận đang được thảo luận)
// Bằng điểm thì bình luận cũ hơn đứng trước để giữ mạch hội thoại.

export const RELEVANCE_POINTS = { mine: 5, postAuthor: 3, friend: 2, perReaction: 1, perReply: 2 };

/** Những gì cần biết về một bình luận để chấm điểm. */
export interface CommentFacts {
  authorId: string;
  reactions: number; // số cảm xúc
  replies: number; // số câu trả lời
}

/** Những gì cần biết về người đang xem. */
export interface CommentViewer {
  viewerId?: string;
  postAuthorId: string;
  friendIds: Set<string>;
}

export function commentRelevance(comment: CommentFacts, viewer: CommentViewer) {
  let score = 0;
  if (comment.authorId === viewer.viewerId) score += RELEVANCE_POINTS.mine;
  if (comment.authorId === viewer.postAuthorId) score += RELEVANCE_POINTS.postAuthor;
  if (viewer.friendIds.has(comment.authorId)) score += RELEVANCE_POINTS.friend;
  score += comment.reactions * RELEVANCE_POINTS.perReaction;
  score += comment.replies * RELEVANCE_POINTS.perReply;
  return score;
}
