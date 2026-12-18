import type { User } from './user';

// Thông báo.

export interface NotificationItem {
  id: string;
  userId: string;
  actor: User; // người gây ra thông báo
  type: 'like' | 'comment' | 'friend_request' | 'friend_accept' | 'system';
  content: string;
  targetId?: string;
  commentId?: string; // thông báo về bình luận: bình luận cần cuộn tới
  focus?: 'join-requests' | 'pending-posts' | 'reports'; // mục cần cuộn tới ở tab Quản trị của nhóm
  targetType?: 'post' | 'profile' | 'group' | 'page' | 'system';
  isRead: boolean;
  createdAt: string;
}
