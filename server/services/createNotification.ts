import { NotificationModel } from '../models/Notification';
import { notificationToJson } from '../format';
import { emitToUser } from '../socketServer';

// Tạo thông báo (vd "A đã bình luận về bài viết của bạn"): lưu vào database rồi đẩy ngay tới người nhận qua Socket.io.

interface NewNotification {
  user: string; // người nhận
  actor: string; // người gây ra (người thích, bình luận...)
  type: 'like' | 'comment' | 'friend_request' | 'friend_accept' | 'system';
  content: string;
  /** Bấm vào thông báo thì mở cái gì. 'system' = thông báo từ quản trị hệ thống (giao diện hiện "Hệ thống" thay vì tên người). */
  targetType?: 'post' | 'profile' | 'group' | 'page' | 'system';
  targetId?: string;
  commentId?: string; // bình luận cần cuộn tới sau khi mở bài viết
  focus?: 'join-requests' | 'pending-posts' | 'reports'; // mục cần cuộn tới ở tab Quản trị của nhóm
}

export async function createNotification(data: NewNotification) {
  const notification = await NotificationModel.create(data);
  await notification.populate('actor');
  emitToUser(data.user, 'notification:new', notificationToJson(notification));
}
