import { Router } from 'express';
import { requireAuth } from '../../jwtAuth';
import { pageCoreRouter } from './core';
import { pageFollowRouter } from './follow';
import { pageAdminsRouter } from './admins';
import { pagePostsRouter } from './posts';
import { pageReviewsRouter } from './reviews';
import { pageInsightsRouter } from './insights';
import { pageScheduledRouter } from './scheduled';
import { pageEventsRouter } from './events';
import { pageConnectRouter } from './connect';

// API Trang / fanpage (/api/pages), chia theo việc:
//   core.ts     — danh sách trang, gợi ý, tạo, xem, sửa, xoá trang
//   follow.ts   — theo dõi / bỏ theo dõi, danh sách người theo dõi
//   admins.ts    — chủ trang giao / gỡ vai trò: quản trị viên, biên tập viên, kiểm duyệt viên
//   posts.ts     — bài viết đăng với tư cách trang
//   scheduled.ts — bài hẹn giờ đăng
//   events.ts    — sự kiện của trang
//   connect.ts   — nhắn tin cho trang, mời bạn bè theo dõi
//   reviews.ts   — đánh giá 1–5 sao
//   insights.ts  — thống kê cho đội quản lý trang
//   helpers.ts   — hàm dùng chung: nạp trang, kiểm tra quyền (vai trò: rules/pageRules.ts)
// Bài của trang luôn công khai; chủ trang, quản trị viên và biên tập viên được đăng.

export const pagesRouter = Router();
pagesRouter.use(requireAuth);

pagesRouter.use(pageCoreRouter);
pagesRouter.use(pageFollowRouter);
pagesRouter.use(pageAdminsRouter);
pagesRouter.use(pagePostsRouter);
pagesRouter.use(pageReviewsRouter);
pagesRouter.use(pageInsightsRouter);
pagesRouter.use(pageScheduledRouter);
pagesRouter.use(pageEventsRouter);
pagesRouter.use(pageConnectRouter);
