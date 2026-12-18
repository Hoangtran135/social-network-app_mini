import { Router } from 'express';
import { requireAuth, requireAdmin } from '../../jwtAuth';
import { adminStatsRouter } from './stats';
import { adminUsersRouter } from './users';
import { adminContentRouter } from './content';
import { adminReportsRouter } from './reports';
import { adminAnnouncementsRouter } from './announcements';

// API quản trị hệ thống (/api/admin) — chỉ tài khoản có role = admin:
//   stats.ts         — /stats: số liệu tổng quan, /audit-logs: nhật ký quản trị
//   users.ts         — /users: danh sách, khoá / mở khoá, đổi quyền
//   content.ts       — /posts, /comments, /groups, /pages: danh sách + gỡ nội dung vi phạm
//   reports.ts       — /reports: báo cáo vi phạm của người dùng
//   announcements.ts — /announcements: thông báo hệ thống tới mọi người
//   removal.ts       — hàm gỡ một nội dung và báo cho chủ của nó
//   format.ts        — dạng dữ liệu trả về cho trang quản trị

export const adminRouter = Router();
adminRouter.use(requireAuth, requireAdmin);

adminRouter.use(adminStatsRouter);
adminRouter.use('/users', adminUsersRouter);
adminRouter.use(adminContentRouter);
adminRouter.use('/reports', adminReportsRouter);
adminRouter.use('/announcements', adminAnnouncementsRouter);
