import { Router } from 'express';
import { requireAuth } from '../../jwtAuth';
import { conversationsRouter } from './conversations';
import { chatMessagesRouter } from './messages';

// API tin nhắn (/api/messages), chia theo việc:
//   conversations.ts — cuộc trò chuyện: danh sách, tạo chat 1-1 / nhóm, đặt biệt danh, đổi màu
//   messages.ts      — tin nhắn: đọc, gửi, chia sẻ bài viết, thu hồi, xoá với tôi, thả cảm xúc
//   helpers.ts       — hàm dùng chung: kiểm tra thành viên, gửi realtime
// Sự kiện gửi tới các thành viên: tin MỚI là "message:new"; tin CŨ vừa thay đổi (cảm xúc, thu hồi) là "message:update"
// để bên nhận không tính nhầm thành tin chưa đọc; ai đó vừa đọc tin là "message:read".

export const messagesRouter = Router();
messagesRouter.use(requireAuth);
messagesRouter.use(conversationsRouter);
messagesRouter.use(chatMessagesRouter);
