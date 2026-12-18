import { Router } from 'express';
import { requireAuth } from '../../jwtAuth';
import { friendListRouter } from './list';
import { friendRequestsRouter } from './requests';

// API bạn bè (/api/friends):
//   list.ts     — danh sách bạn bè, gợi ý kết bạn, huỷ kết bạn
//   requests.ts — lời mời kết bạn: gửi, xem, chấp nhận, từ chối, huỷ

export const friendsRouter = Router();
friendsRouter.use(requireAuth);

friendsRouter.use('/requests', friendRequestsRouter); // đặt trước list.ts để DELETE '/requests/:id' không lẫn với '/:userId'
friendsRouter.use(friendListRouter);
