import { Router } from 'express';
import { requireAuth } from '../../jwtAuth';
import { postFeedRouter } from './feed';
import { postManageRouter } from './manage';
import { postEditRouter } from './edit';
import { postInteractRouter } from './interact';
import { postSettingsRouter } from './settings';

// API bài viết (/api/posts), chia theo việc:
//   feed.ts     — các danh sách: bảng tin, "Dành cho bạn", kỷ niệm, đã lưu
//   manage.ts   — xem một bài, đăng bài, xoá bài
//   edit.ts     — sửa bài (có lịch sử chỉnh sửa, có luật riêng cho bài trong nhóm)
//   interact.ts — người xem tương tác: cảm xúc, bình chọn, lưu, ẩn, chia sẻ
//   settings.ts — chủ bài điều chỉnh: ghim bài, tắt bình luận, ghim bình luận
//   helpers.ts  — hàm dùng chung
// Mọi thay đổi đều được đẩy ngay tới người đang xem (sự kiện post:new / post:update / post:delete).

export const postsRouter = Router();
postsRouter.use(requireAuth); // mọi API bài viết đều phải đăng nhập

// feed phải đứng TRƯỚC manage: nếu không, "/saved" sẽ bị hiểu là "/:id" với id = "saved"
postsRouter.use(postFeedRouter);
postsRouter.use(postManageRouter);
postsRouter.use(postEditRouter);
postsRouter.use(postInteractRouter);
postsRouter.use(postSettingsRouter);
