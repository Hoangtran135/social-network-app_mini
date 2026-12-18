import { Router } from 'express';
import { NotificationModel } from '../models/Notification';
import { requireAuth } from '../jwtAuth';
import { notificationToJson } from '../format';
import { pageParams } from '../utils/pagination';
import { emitToUser } from '../socketServer';

// API thông báo (/api/notifications): lấy danh sách (có phân trang), đánh dấu đã đọc.
// (Thông báo được TẠO ở file server/services/createNotification.ts, gọi từ các route khác.)

export const notificationsRouter = Router();
notificationsRouter.use(requireAuth);

/** Lấy danh sách thông báo */
notificationsRouter.get('/', async (req, res) => {
  const { limit, skip } = pageParams(req.query, 30);
  const notifications = await NotificationModel.find({ user: req.userId }).sort({ createdAt: -1 }).limit(limit).skip(skip).populate('actor');
  res.json({ notifications: notifications.map(notificationToJson) });
});

/** Đánh dấu đã đọc tất cả thông báo */
notificationsRouter.patch('/read-all', async (req, res) => {
  await NotificationModel.updateMany({ user: req.userId }, { isRead: true });
  res.json({ ok: true });
  emitToUser(req.userId, 'notifications:read', { all: true }); // các tab / thiết bị khác của mình cũng tắt chấm chưa đọc ngay
});

/** Đánh dấu đã đọc một thông báo (chỉ thông báo của chính mình; không có → 404 như mọi API khác) */
notificationsRouter.patch('/:id/read', async (req, res) => {
  const result = await NotificationModel.updateOne({ _id: req.params.id, user: req.userId }, { isRead: true });
  if (result.matchedCount === 0) return res.status(404).json({ error: 'Không tìm thấy thông báo.' });
  res.json({ ok: true });
  emitToUser(req.userId, 'notifications:read', { id: req.params.id });
});
