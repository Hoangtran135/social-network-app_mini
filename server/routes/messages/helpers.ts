import { RequestHandler } from 'express';
import { ConversationModel } from '../../models/Conversation';
import { MessageModel } from '../../models/Message';
import { conversationToJson, messageToJson, getId, Doc } from '../../format';
import { emitToUsers } from '../../socketServer';
import { isBlockedBetween } from '../../rules/privacyRules';

// Phần dùng chung của các route tin nhắn.

export const CANNOT_MESSAGE = 'Không thể nhắn tin với người dùng này.';

/** Khi đọc tin nhắn: kèm người gửi, và tin đang được trả lời (cùng người gửi tin đó) để hiện trích dẫn. */
export const MESSAGE_POPULATE = ['sender', { path: 'replyTo', populate: { path: 'sender' } }];
/** Khi đọc cuộc trò chuyện: kèm thành viên, tin đang ghim (cùng người gửi) và trang (nếu là tin nhắn với trang). */
export const CONVERSATION_POPULATE = ['participants', { path: 'pinnedMessage', populate: { path: 'sender' } }, 'page'];

/** Id các thành viên của cuộc trò chuyện. */
export function getMemberIds(conversation: Doc): string[] {
  return conversation.participants.map(getId);
}

/** Id các thành viên khác, trừ một người. */
function getOtherIds(conversation: Doc, userId: string) {
  return getMemberIds(conversation).filter((id) => id !== userId);
}

/** Middleware: tìm cuộc trò chuyện theo :id và kiểm tra người gọi là thành viên. */
export const requireMember: RequestHandler = async (req, res, next) => {
  const conversation = await ConversationModel.findById(req.params.id);
  if (!conversation) return res.status(404).json({ error: 'Không tìm thấy cuộc trò chuyện.' });
  if (!getMemberIds(conversation).includes(req.userId)) {
    return res.status(403).json({ error: 'Bạn không phải là thành viên của cuộc trò chuyện này.' });
  }
  res.locals.conversation = conversation;
  next();
};

/** Middleware (sau requireMember): chỉ dùng cho nhóm chat. */
export const requireGroupChat: RequestHandler = (_req, res, next) => {
  if (!res.locals.conversation.isGroup) return res.status(400).json({ error: 'Chỉ nhóm chat mới có chức năng này.' });
  next();
};

/** Middleware (sau requireMember): chat 1-1 mà hai bên chặn nhau thì không gửi tin, đổi biệt danh / màu, thả cảm xúc được nữa. */
export const requireNotBlocked: RequestHandler = async (req, res, next) => {
  const { conversation } = res.locals;
  const [otherId] = getOtherIds(conversation, req.userId);
  // Tin nhắn với trang: đã kiểm tra chặn lúc bắt đầu cuộc trò chuyện
  if (!conversation.isGroup && !conversation.page && (await isBlockedBetween(req.userId, otherId))) {
    return res.status(403).json({ error: CANNOT_MESSAGE });
  }
  next();
};

/** Đẩy tin nhắn MỚI tới các thành viên khác (người gửi đã có tin trong kết quả trả về). */
export function broadcastMessage(conversation: Doc, message: unknown, senderId: string) {
  emitToUsers(getOtherIds(conversation, senderId), 'message:new', { conversationId: conversation.id, message });
}

/** Báo cho các thành viên khác thông tin mới của cuộc trò chuyện (biệt danh, màu...) để mọi bên thấy giống nhau ngay. */
export function broadcastConversation(conversation: Doc, actorId: string) {
  emitToUsers(getOtherIds(conversation, actorId), 'conversation:update', { conversation: conversationToJson(conversation) });
}

/** Đưa cuộc trò chuyện lên đầu danh sách (danh sách xếp theo updatedAt). */
export function touchConversation(conversationId: unknown) {
  return ConversationModel.findByIdAndUpdate(conversationId, { updatedAt: new Date() });
}

/** Tạo tin nhắn hệ thống, vd "A đã đổi màu chủ đề". Với người gây ra (actorId) thì tin này tính là đã đọc. */
export async function createSystemMessage(conversationId: string, actorId: string, content: string) {
  const message = await MessageModel.create({ conversation: conversationId, kind: 'system', content, readBy: [actorId] });
  await touchConversation(conversationId);
  return message;
}

/** Đánh dấu mình đã đọc mọi tin trong cuộc trò chuyện, và báo cho người khác để tin của họ chuyển sang "Đã xem" ngay. */
export async function markAsRead(conversation: Doc, userId: string) {
  const unreadMessages = { conversation: conversation._id, sender: { $ne: userId }, readBy: { $ne: userId } };
  const { modifiedCount } = await MessageModel.updateMany(unreadMessages, { $addToSet: { readBy: userId } });
  if (modifiedCount === 0) return; // không có tin nào vừa được đọc thì không cần báo
  emitToUsers(getOtherIds(conversation, userId), 'message:read', { conversationId: conversation.id, userId });
}

/** Lưu tin nhắn cũ vừa thay đổi (cảm xúc, thu hồi) và báo cho MỌI thành viên, kể cả mình (để các tab khác cũng cập nhật). */
export async function saveAndBroadcast(conversation: Doc, message: Doc) {
  await message.save();
  await message.populate(MESSAGE_POPULATE);
  const memberIds = getMemberIds(conversation);
  const json = messageToJson(message, memberIds);
  emitToUsers(memberIds, 'message:update', { conversationId: conversation.id, message: json });
  return json;
}
