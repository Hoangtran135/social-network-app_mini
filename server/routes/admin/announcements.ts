import { Router } from 'express';
import { AnnouncementModel } from '../../models/Announcement';
import { NotificationModel } from '../../models/Notification';
import { UserModel } from '../../models/User';
import { validate, announcementSchema } from '../../validation';
import { pageParams } from '../../utils/pagination';
import { logAdminAction } from '../../services/auditLog';
import { getId, notificationToJson } from '../../format';
import { emitToUser } from '../../socketServer';
import { announcementToJson } from './format';
import { PERSON_FIELDS } from './helpers';

// Thông báo hệ thống: quản trị viên soạn → mọi tài khoản đang hoạt động đều nhận được một thông báo.

export const adminAnnouncementsRouter = Router();

const BATCH_SIZE = 500;

/** Các thông báo đã gửi, mới nhất trước. */
adminAnnouncementsRouter.get('/', async (req, res) => {
  const { limit, skip } = pageParams(req.query, 30);
  const announcements = await AnnouncementModel.find()
    .sort({ createdAt: -1 })
    .skip(skip)
    .limit(limit)
    .populate('createdBy', PERSON_FIELDS);
  res.json({ announcements: announcements.map(announcementToJson) });
});

/** Tạo thông báo cho một nhóm người nhận và đẩy ngay tới ai đang mở trang. */
async function sendToUsers(userIds: string[], adminId: string, content: string) {
  const notifications = await NotificationModel.insertMany(
    userIds.map((user) => ({ user, actor: adminId, type: 'system', content, targetType: 'system' }))
  );
  await NotificationModel.populate(notifications, { path: 'actor' });
  for (const notification of notifications) {
    emitToUser(getId(notification.user), 'notification:new', notificationToJson(notification));
  }
}

/** Gửi cho mọi tài khoản không bị khoá, mỗi lượt 500 người để không phải tải toàn bộ người dùng vào bộ nhớ một lúc. */
async function sendToEveryone(adminId: string, content: string) {
  // cursor: đọc người dùng ra dần dần thay vì lấy hết cùng lúc
  const users = UserModel.find({ banned: { $ne: true } }).select('_id').lean().cursor({ batchSize: BATCH_SIZE });
  let batch: string[] = [];
  for await (const user of users) {
    batch.push(getId(user));
    if (batch.length === BATCH_SIZE) {
      await sendToUsers(batch, adminId, content);
      batch = [];
    }
  }
  if (batch.length > 0) await sendToUsers(batch, adminId, content); // những người còn lại
}

/** Soạn và gửi thông báo hệ thống. */
adminAnnouncementsRouter.post('/', validate(announcementSchema), async (req, res) => {
  const { title, message, type } = req.body;
  const announcement = await AnnouncementModel.create({ title, message, type, createdBy: req.userId });
  await announcement.populate('createdBy', PERSON_FIELDS);
  await sendToEveryone(req.userId, `${title}: ${message}`);
  await logAdminAction(req.userId, 'announcement.create', 'announcement', announcement.id, { title, type });
  res.status(201).json({ announcement: announcementToJson(announcement) });
});

/** Xoá khỏi danh sách đã gửi (thông báo đã tới người dùng thì vẫn giữ nguyên). */
adminAnnouncementsRouter.delete('/:id', async (req, res) => {
  const deleted = await AnnouncementModel.findByIdAndDelete(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Không tìm thấy thông báo.' });
  await logAdminAction(req.userId, 'announcement.delete', 'announcement', req.params.id, { title: deleted.title });
  res.json({ ok: true });
});
