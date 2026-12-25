import { Router } from 'express';
import { requireAuth } from '../../jwtAuth';
import { groupCoreRouter } from './core';
import { groupJoinRouter } from './join';
import { groupMembersRouter } from './members';
import { groupPostsRouter } from './posts';
import { groupPendingPostsRouter } from './pendingPosts';
import { groupReportsRouter } from './reports';
import { groupEventsRouter } from './events';
import { groupExtrasRouter } from './extras';

// API nhóm giao lưu (/api/groups), chia theo việc:
//   core.ts         — danh sách, gợi ý, tạo, xem, sửa, xoá nhóm
//   join.ts         — xin tham gia, rời nhóm
//   members.ts      — danh sách thành viên, duyệt / từ chối, đuổi, đổi vai trò, chuyển quyền chủ nhóm
//   posts.ts        — bài viết trong nhóm: danh sách, đăng, ghim, xoá
//   pendingPosts.ts — duyệt / từ chối bài đang chờ
//   reports.ts      — thành viên báo cáo bài, quản trị viên xử lý
//   events.ts       — sự kiện của nhóm
//   extras.ts       — mời bạn bè, cấm thành viên, ảnh, hashtag, thống kê, chat chung của nhóm
//   helpers.ts      — hàm dùng chung: nạp nhóm, kiểm tra vai trò, gửi thông báo

export const groupsRouter = Router();
groupsRouter.use(requireAuth);

groupsRouter.use(groupExtrasRouter); // trước groupCoreRouter: có GET /invites, phải khớp trước GET /:id
groupsRouter.use(groupCoreRouter);
groupsRouter.use(groupJoinRouter);
groupsRouter.use(groupMembersRouter);
groupsRouter.use(groupPostsRouter);
groupsRouter.use(groupPendingPostsRouter);
groupsRouter.use(groupReportsRouter);
groupsRouter.use(groupEventsRouter);
