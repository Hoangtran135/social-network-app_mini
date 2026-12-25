import { Comment, Post, Story } from '../../../types';
import { SocialStore } from '../store';
import { EventHandlers } from './types';

/**
 * Dữ liệu bài viết server gửi chung cho nhiều người nên không biết MÌNH đã lưu bài chưa, đã bình chọn gì trong thăm dò.
 * → Lấy bản mới nhưng giữ lại hai thông tin riêng đó từ bản cũ đang có trên máy.
 */
function keepMyOwnState(newPost: Post, oldPost: Post): Post {
  const merged = { ...newPost, isSaved: oldPost.isSaved };
  if (newPost.poll) merged.poll = { ...newPost.poll, myVotes: oldPost.poll?.myVotes ?? [] };
  return merged;
}

/** Sự kiện về bài viết, bình luận và story. */
export function contentEvents(store: SocialStore): EventHandlers {
  const { setPosts, setForYouPosts, setComments, setStories, updatePosts, changeCommentsCount, removeComment } = store;

  return {
    // Bài mới thì thêm lên đầu; bài đã có (vd bản "chờ duyệt" vừa được duyệt) thì thay bằng bản mới, giữ trạng thái "đã lưu" của mình
    'post:new': ({ post }: { post: Post }) => {
      setPosts((list) => {
        const exists = list.some((item) => item.id === post.id);
        if (!exists) return [post, ...list];
        return list.map((item) => (item.id === post.id ? { ...post, isSaved: item.isSaved } : item));
      });
      // Bài thường (không phải bài nhóm, reel, bài trên tường người khác) thì hiện luôn ở đầu bảng tin trang chủ
      const isFeedPost = !post.groupId && !post.kind && !post.wallOwnerId;
      if (isFeedPost) {
        setForYouPosts((list) => {
          const exists = list.some((item) => item.id === post.id);
          if (exists) return list;
          return [post, ...list];
        });
      }
    },
    'post:update': ({ post }: { post: Post }) => {
      updatePosts((list) => list.map((item) => (item.id === post.id ? keepMyOwnState(post, item) : item)));
    },
    'post:delete': ({ postId }: { postId: string }) => {
      updatePosts((list) => list.filter((item) => item.id !== postId));
    },

    'comment:new': ({ postId, comment }: { postId: string; comment: Comment }) => {
      setComments((prev) => {
        const others = (prev[postId] || []).filter((item) => item.id !== comment.id);
        return { ...prev, [postId]: [...others, comment] };
      });
      changeCommentsCount(postId, 1);
    },
    // Bình luận được sửa → thay nội dung mới (chỉ khi mình đang có danh sách bình luận của bài đó)
    'comment:update': ({ postId, comment }: { postId: string; comment: Comment }) => {
      setComments((prev) => {
        if (!prev[postId]) return prev;
        return { ...prev, [postId]: prev[postId].map((item) => (item.id === comment.id ? comment : item)) };
      });
    },
    // removedCount: số bình luận bị xoá (bình luận gốc + các câu trả lời của nó)
    'comment:delete': ({ postId, commentId, removedCount }: { postId: string; commentId: string; removedCount: number }) => {
      removeComment(postId, commentId, removedCount);
    },

    'story:new': ({ story }: { story: Story }) => {
      setStories((list) => [story, ...list.filter((item) => item.id !== story.id)]);
    },
    'story:delete': ({ storyId }: { storyId: string }) => {
      setStories((list) => list.filter((item) => item.id !== storyId));
    },
  };
}
