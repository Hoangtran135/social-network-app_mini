import { Router } from 'express';
import { requireAuth } from '../../jwtAuth';
import { userProfileRouter } from './profile';
import { userFollowRouter } from './follow';
import { userBlockRouter } from './block';

// API người dùng (/api/users):
//   profile.ts — tìm người, xem / sửa hồ sơ, bài viết trên trang cá nhân, đổi mật khẩu
//   follow.ts  — theo dõi / bỏ theo dõi
//   block.ts   — chặn / bỏ chặn

export const usersRouter = Router();
usersRouter.use(requireAuth);

usersRouter.use(userProfileRouter);
usersRouter.use(userFollowRouter);
usersRouter.use(userBlockRouter);
