import { Request, Response, Router } from 'express';
import { MessageModel } from '../../models/Message';
import { PostModel } from '../../models/Post';
import { validate, reactMessageSchema, sendMessageSchema, sharePostToChatSchema } from '../../validation';
import { messageToJson, getId, Doc } from '../../format';
import { canViewPost } from '../../rules/groupRules';
import {
  broadcastMessage,
  getMemberIds,
  markAsRead,
  requireMember,
  requireNotBlocked,
  saveAndBroadcast,
  touchConversation,
} from './helpers';

// Tin nhắn trong một cuộc trò chuyện: đọc, gửi, chia sẻ bài viết, thu hồi, xoá với tôi, thả cảm xúc.

export const chatMessagesRouter = Router();

const MAX_MESSAGES = 500;
const MESSAGE_NOT_FOUND = 'Không tìm thấy tin nhắn.';

/** Tìm tin nhắn theo :messageId, và tin đó phải thuộc đúng cuộc trò chuyện :id. */
function findMessage(req: Request) {
  return MessageModel.findOne({ _id: req.params.messageId, conversation: req.params.id });
}

/** Tạo tin nhắn, gửi cho các thành viên khác và trả về cho người gửi. */
async function sendMessage(req: Request, res: Response, data: Record<string, unknown>) {
  const { conversation } = res.locals;
  const message = await MessageModel.create({ conversation: conversation._id, sender: req.userId, readBy: [req.userId], ...data });
  await message.populate('sender');
  await touchConversation(conversation._id);
  const json = messageToJson(message, getMemberIds(conversation));
  broadcastMessage(conversation, json, req.userId);
  res.json({ message: json });
}

/** Lấy các tin nhắn MỚI NHẤT, trả về theo thứ tự cũ → mới để hiện từ trên xuống. Mở ra xem cũng tính là đã đọc. */
chatMessagesRouter.get('/conversations/:id/messages', requireMember, async (req, res) => {
  const { conversation } = res.locals;
  const newestFirst = await MessageModel.find({ conversation: conversation._id, deletedFor: { $ne: req.userId } })
    .sort({ createdAt: -1 })
    .limit(MAX_MESSAGES)
    .populate('sender');
  await markAsRead(conversation, req.userId);
  const memberIds = getMemberIds(conversation);
  res.json({ messages: newestFirst.reverse().map((message: Doc) => messageToJson(message, memberIds)) });
});

/** Đánh dấu đã đọc: cửa sổ chat đang mở mà có tin mới tới thì gọi API này (không cần tải lại cả danh sách tin). */
chatMessagesRouter.post('/conversations/:id/read', requireMember, async (req, res) => {
  await markAsRead(res.locals.conversation, req.userId);
  res.json({ ok: true });
});

/** Gửi tin nhắn: chữ và / hoặc ảnh, video đính kèm. */
chatMessagesRouter.post('/conversations/:id/messages', validate(sendMessageSchema), requireMember, requireNotBlocked, (req, res) =>
  sendMessage(req, res, { content: req.body.content, attachments: req.body.attachments })
);

/** Chia sẻ một bài viết vào chat, có thể kèm lời nhắn. */
chatMessagesRouter.post('/conversations/:id/share-post', validate(sharePostToChatSchema), requireMember, requireNotBlocked, async (req, res) => {
  const { postId, message } = req.body;
  const post = await PostModel.findById(postId);
  if (post?.group) return res.status(400).json({ error: 'Không thể chia sẻ bài viết trong nhóm qua tin nhắn.' });
  if (!post || !(await canViewPost(post, req.userId))) return res.status(404).json({ error: 'Không tìm thấy bài viết.' });
  await sendMessage(req, res, { content: message || '', sharedPostId: postId });
});

/** Thu hồi tin nhắn của mình: xoá nội dung với TẤT CẢ mọi người, chỉ còn dòng "Tin nhắn đã được thu hồi". */
chatMessagesRouter.delete('/conversations/:id/messages/:messageId', requireMember, async (req, res) => {
  const message = await findMessage(req);
  if (!message) return res.status(404).json({ error: MESSAGE_NOT_FOUND });
  if (getId(message.sender) !== req.userId) return res.status(403).json({ error: 'Bạn chỉ có thể thu hồi tin nhắn của chính mình.' });

  message.isRecalled = true;
  message.content = '';
  message.attachments = [];
  message.sharedPostId = undefined;
  message.reactions = new Map();
  res.json({ message: await saveAndBroadcast(res.locals.conversation, message) });
});

/** "Xoá với tôi": ẩn tin nhắn khỏi phía mình, người khác vẫn thấy (khác với thu hồi). */
chatMessagesRouter.post('/conversations/:id/messages/:messageId/delete-for-me', requireMember, async (req, res) => {
  const message = await findMessage(req);
  if (!message) return res.status(404).json({ error: MESSAGE_NOT_FOUND });
  await MessageModel.updateOne({ _id: message._id }, { $addToSet: { deletedFor: req.userId } });
  res.json({ ok: true });
});

/** Thả cảm xúc lên tin nhắn. Không gửi emoji, hoặc gửi lại đúng emoji đang có = bỏ cảm xúc. */
chatMessagesRouter.post(
  '/conversations/:id/messages/:messageId/react',
  validate(reactMessageSchema),
  requireMember,
  requireNotBlocked,
  async (req, res) => {
    const me = req.userId;
    const { emoji } = req.body;
    const message = await findMessage(req);
    if (!message) return res.status(404).json({ error: MESSAGE_NOT_FOUND });

    const shouldRemove = !emoji || message.reactions.get(me) === emoji;
    if (shouldRemove) message.reactions.delete(me);
    else message.reactions.set(me, emoji);
    res.json({ message: await saveAndBroadcast(res.locals.conversation, message) });
  }
);
