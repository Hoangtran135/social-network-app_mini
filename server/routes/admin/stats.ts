import { Router } from 'express';
import { UserModel } from '../../models/User';
import { PostModel } from '../../models/Post';
import { CommentModel } from '../../models/Comment';
import { GroupModel } from '../../models/Group';
import { PageModel } from '../../models/Page';
import { ReportModel } from '../../models/Report';
import { AuditLogModel } from '../../models/AuditLog';
import { pageParams } from '../../utils/pagination';
import { auditLogToJson } from './format';
import { PERSON_FIELDS } from './helpers';

// Số liệu tổng quan của trang quản trị và nhật ký các việc quản trị viên đã làm.

export const adminStatsRouter = Router();

/** Các con số tổng quan. (estimatedDocumentCount: đếm cả bảng rất nhanh, nhưng không lọc theo điều kiện được.) */
adminStatsRouter.get('/stats', async (_req, res) => {
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  const [users, online, banned, admins, newToday, posts, reels, comments, groups, pages, pendingReports] = await Promise.all([
    UserModel.estimatedDocumentCount(),
    UserModel.countDocuments({ isOnline: true }),
    UserModel.countDocuments({ banned: true }),
    UserModel.countDocuments({ role: 'admin' }),
    UserModel.countDocuments({ joinDate: { $gte: startOfToday } }),
    PostModel.countDocuments({ kind: { $ne: 'reel' } }),
    PostModel.countDocuments({ kind: 'reel' }),
    CommentModel.estimatedDocumentCount(),
    GroupModel.estimatedDocumentCount(),
    PageModel.estimatedDocumentCount(),
    ReportModel.countDocuments({ status: 'pending' }),
  ]);
  res.json({
    stats: { users, online, banned, admins, newToday, posts, reels, comments, groups, pages, pendingReports },
  });
});

/** Nhật ký quản trị, mới nhất trước. */
adminStatsRouter.get('/audit-logs', async (req, res) => {
  const { limit, skip } = pageParams(req.query, 30);
  const [logs, total] = await Promise.all([
    AuditLogModel.find().sort({ createdAt: -1 }).skip(skip).limit(limit).populate('admin', PERSON_FIELDS),
    AuditLogModel.estimatedDocumentCount(),
  ]);
  res.json({ logs: logs.map(auditLogToJson), total });
});
