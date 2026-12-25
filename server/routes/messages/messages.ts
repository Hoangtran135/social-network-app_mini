import { Request, Response, Router } from 'express';
import { MessageModel } from '../../models/Message';
import { PostModel } from '../../models/Post';
import { UserModel } from '../../models/User';
import { validate, reactMessageSchema, sendMessageSchema, sharePostToChatSchema, editMessageSchema } from '../../validation';
import { conversationToJson, messageToJson, getId, Doc } from '../../format';
import { containsRegex } from '../../utils/regex';
import { canViewPost } from '../../rules/groupRules';
import {
  broadcastConversation,
  broadcastMessage,
  CONVERSATION_POPULATE,
  createSystemMessage,
  getMemberIds,
  MESSAGE_POPULATE,
  markAsRead,
  requireMember,
  requireNotBlocked,
  saveAndBroadcast,
  touchConversation,
} from './helpers';

// Tin nhắn trong một cuộc trò chuyện: đọc, gửi (có thể trả lời một tin), chia sẻ bài viết, sửa, thu hồi, xoá với tôi,
// thả cảm xúc, ghim, tìm kiếm, xem kho ảnh / tệp đã gửi.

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
  await message.populate(MESSAGE_POPULATE);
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
    .populate(MESSAGE_POPULATE);
  await markAsRead(conversation, req.userId);
  const memberIds = getMemberIds(conversation);
  res.json({ messages: newestFirst.reverse().map((message: Doc) => messageToJson(message, memberIds)) });
});

/** Đánh dấu đã đọc: cửa sổ chat đang mở mà có tin mới tới thì gọi API này (không cần tải lại cả danh sách tin). */
chatMessagesRouter.post('/conversations/:id/read', requireMember, async (req, res) => {
  await markAsRead(res.locals.conversation, req.userId);
  res.json({ ok: true });
});

/** Gửi tin nhắn: chữ và / hoặc ảnh, video, ghi âm đính kèm. Có replyToId = trả lời một tin trong cùng cuộc trò chuyện. */
chatMessagesRouter.post('/conversations/:id/messages', validate(sendMessageSchema), requireMember, requireNotBlocked, async (req, res) => {
  const { content, attachments, replyToId } = req.body;
  if (replyToId) {
    const repliedMessage = await MessageModel.exists({ _id: replyToId, conversation: req.params.id });
    if (!repliedMessage) return res.status(404).json({ error: 'Không tìm thấy tin nhắn được trả lời.' });
  }
  await sendMessage(req, res, { content, attachments, replyTo: replyToId });
});

/** Tìm tin nhắn theo nội dung (tối đa 50 tin, mới nhất trước). Bỏ tin đã thu hồi và tin mình đã "xoá với tôi". */
chatMessagesRouter.get('/conversations/:id/messages/search', requireMember, async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  if (!query) return res.json({ messages: [] });
  const found = await MessageModel.find({
    conversation: req.params.id,
    kind: 'text',
    isRecalled: false,
    deletedFor: { $ne: req.userId },
    content: containsRegex(query),
  })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate(MESSAGE_POPULATE);
  const memberIds = getMemberIds(res.locals.conversation);
  res.json({ messages: found.map((message: Doc) => messageToJson(message, memberIds)) });
});

/** Kho ảnh, video, ghi âm đã gửi trong cuộc trò chuyện (mới nhất trước, tối đa 200 tệp). */
chatMessagesRouter.get('/conversations/:id/media', requireMember, async (req, res) => {
  const withFiles = await MessageModel.find({
    conversation: req.params.id,
    isRecalled: false,
    deletedFor: { $ne: req.userId },
    'attachments.0': { $exists: true },
  })
    .sort({ createdAt: -1 })
    .limit(200)
    .populate('sender');
  const media = withFiles.flatMap((message: Doc) =>
    message.attachments.map((file: Doc) => ({
      type: file.type,
      url: file.url,
      name: file.name,
      messageId: getId(message),
      senderName: message.sender?.name,
      createdAt: message.createdAt,
    }))
  );
  res.json({ media: media.slice(0, 200) });
});

/** Sửa nội dung tin nhắn chữ của mình (tin đã thu hồi thì không sửa được). Mọi thành viên thấy nhãn "đã chỉnh sửa". */
chatMessagesRouter.patch('/conversations/:id/messages/:messageId', validate(editMessageSchema), requireMember, requireNotBlocked, async (req, res) => {
  const message = await findMessage(req);
  if (!message) return res.status(404).json({ error: MESSAGE_NOT_FOUND });
  if (getId(message.sender) !== req.userId) return res.status(403).json({ error: 'Bạn chỉ có thể sửa tin nhắn của chính mình.' });
  if (message.isRecalled || message.kind !== 'text') return res.status(400).json({ error: 'Không thể sửa tin nhắn này.' });
  message.content = req.body.content;
  message.editedAt = new Date();
  res.json({ message: await saveAndBroadcast(res.locals.conversation, message) });
});

/** Ghim / bỏ ghim một tin nhắn (mỗi cuộc trò chuyện ghim được 1 tin). Ghim tin đang ghim lần nữa = bỏ ghim. */
chatMessagesRouter.post('/conversations/:id/messages/:messageId/pin', requireMember, requireNotBlocked, async (req, res) => {
  const { conversation } = res.locals;
  const message = await findMessage(req);
  if (!message) return res.status(404).json({ error: MESSAGE_NOT_FOUND });
  if (message.isRecalled || message.kind !== 'text') return res.status(400).json({ error: 'Không thể ghim tin nhắn này.' });

  const isPinned = getId(conversation.pinnedMessage) === getId(message);
  conversation.pinnedMessage = isPinned ? undefined : message._id;
  await conversation.save();
  await conversation.populate(CONVERSATION_POPULATE);
  const actor = await UserModel.findById(req.userId);
  const text = isPinned ? `${actor?.name} đã bỏ ghim một tin nhắn.` : `${actor?.name} đã ghim một tin nhắn.`;
  const systemMessage = await createSystemMessage(conversation.id, req.userId, text);
  broadcastConversation(conversation, req.userId);
  broadcastMessage(conversation, messageToJson(systemMessage, getMemberIds(conversation)), req.userId);
  res.json({ conversation: conversationToJson(conversation), systemMessage: messageToJson(systemMessage) });
});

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
  const json = await saveAndBroadcast(res.locals.conversation, message);

  // Tin đang ghim bị thu hồi → bỏ ghim, báo cho mọi người để banner ghim biến mất
  const { conversation } = res.locals;
  if (getId(conversation.pinnedMessage) === getId(message)) {
    conversation.pinnedMessage = undefined;
    await conversation.save();
    await conversation.populate(CONVERSATION_POPULATE);
    broadcastConversation(conversation, req.userId);
  }
  res.json({ message: json });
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
