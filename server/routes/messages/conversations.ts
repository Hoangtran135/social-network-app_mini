import { Router } from 'express';
import { ConversationModel } from '../../models/Conversation';
import { MessageModel } from '../../models/Message';
import { UserModel } from '../../models/User';
import { validate, createConversationSchema, setNicknameSchema, setThemeSchema } from '../../validation';
import { conversationToJson, messageToJson, Doc } from '../../format';
import { getBlockedIds, isBlockedBetween } from '../../rules/privacyRules';
import {
  broadcastConversation,
  broadcastMessage,
  CANNOT_MESSAGE,
  createSystemMessage,
  getMemberIds,
  requireMember,
  requireNotBlocked,
} from './helpers';

// Cuộc trò chuyện: danh sách, tạo chat 1-1 / nhóm, đặt biệt danh, đổi màu chủ đề.

export const conversationsRouter = Router();

/** Danh sách cuộc trò chuyện của mình, mới nhất trước; mỗi cuộc kèm tin cuối cùng và số tin chưa đọc. */
conversationsRouter.get('/conversations', async (req, res) => {
  const me = req.userId;
  const conversations = await ConversationModel.find({ participants: me }).sort({ updatedAt: -1 }).populate('participants');
  const withLastMessage = async (conversation: Doc) => {
    const notDeleted = { conversation: conversation._id, deletedFor: { $ne: me } }; // bỏ các tin mình đã "xoá với tôi"
    const [lastMessage, unreadCount] = await Promise.all([
      MessageModel.findOne(notDeleted).sort({ createdAt: -1 }).populate('sender'),
      MessageModel.countDocuments({ ...notDeleted, sender: { $ne: me }, readBy: { $ne: me } }),
    ]);
    return conversationToJson(conversation, lastMessage, unreadCount);
  };
  res.json({ conversations: await Promise.all(conversations.map(withLastMessage)) });
});

/** Tạo nhóm chat và báo ngay cho người được thêm vào. */
async function createGroupChat(creatorId: string, memberIds: string[], name: string) {
  const randomIcon = Math.ceil(Math.random() * 5);
  const conversation = await ConversationModel.create({
    isGroup: true,
    name,
    avatar: `https://api.dicebear.com/7.x/shapes/svg?seed=group${randomIcon}`,
    participants: memberIds,
  });
  const creator = await UserModel.findById(creatorId);
  const systemMessage = await createSystemMessage(conversation.id, creatorId, `${creator?.name || 'Ai đó'} đã tạo nhóm "${name}".`);
  await conversation.populate('participants');
  broadcastMessage(conversation, messageToJson(systemMessage, memberIds), creatorId);
  return conversation;
}

/** Tạo cuộc trò chuyện. Từ 3 người trở lên là nhóm chat; 2 người là chat riêng (đã có thì mở lại cuộc cũ). */
conversationsRouter.post('/conversations', validate(createConversationSchema), async (req, res) => {
  const me = req.userId;
  const { participantId, participantIds, name } = req.body;
  const invitedIds: string[] = participantIds || [participantId];
  const memberIds = [...new Set([...invitedIds, me])].filter(Boolean); // gồm cả mình, mỗi người một lần

  const existingCount = await UserModel.countDocuments({ _id: { $in: memberIds } });
  if (existingCount !== memberIds.length) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });

  const isGroup = memberIds.length >= 3;
  if (isGroup) {
    if (!name) return res.status(400).json({ error: 'Nhóm chat cần có tên khi có từ 3 thành viên trở lên.' });
    const blockedIds = await getBlockedIds(me);
    if (memberIds.some((id) => blockedIds.has(id))) return res.status(403).json({ error: CANNOT_MESSAGE });
    const groupChat = await createGroupChat(me, memberIds, name);
    return res.json({ conversation: conversationToJson(groupChat) });
  }

  const otherId = memberIds.find((id) => id !== me);
  if (!otherId) return res.status(400).json({ error: 'Không thể tạo cuộc trò chuyện với chính mình.' });
  let conversation = await ConversationModel.findOne({ isGroup: false, participants: { $all: [me, otherId], $size: 2 } });
  if (!conversation) {
    if (await isBlockedBetween(me, otherId)) return res.status(403).json({ error: CANNOT_MESSAGE });
    conversation = await ConversationModel.create({ isGroup: false, participants: [me, otherId] });
  }
  await conversation.populate('participants');
  res.json({ conversation: conversationToJson(conversation) });
});

/** Lưu thay đổi của cuộc trò chuyện, thêm một tin nhắn hệ thống kể lại thay đổi đó, rồi báo cho các thành viên khác. */
async function saveChange(conversation: Doc, actorId: string, text: string) {
  await conversation.save();
  await conversation.populate('participants');
  const systemMessage = await createSystemMessage(conversation.id, actorId, text);
  broadcastConversation(conversation, actorId);
  broadcastMessage(conversation, messageToJson(systemMessage, getMemberIds(conversation)), actorId);
  return { conversation: conversationToJson(conversation), systemMessage: messageToJson(systemMessage) };
}

/** Đặt biệt danh cho một thành viên. Để trống = xoá biệt danh. */
conversationsRouter.patch('/conversations/:id/nickname', validate(setNicknameSchema), requireMember, requireNotBlocked, async (req, res) => {
  const { conversation } = res.locals;
  const { userId, nickname } = req.body;
  if (!getMemberIds(conversation).includes(userId)) {
    return res.status(400).json({ error: 'Người này không ở trong cuộc trò chuyện.' });
  }
  if (nickname) conversation.nicknames.set(userId, nickname);
  else conversation.nicknames.delete(userId);

  const [actor, target] = await Promise.all([UserModel.findById(req.userId), UserModel.findById(userId)]);
  const targetName = target?.name || 'thành viên'; // target rỗng khi tài khoản đã bị xoá
  const who = userId === req.userId ? 'mình' : targetName;
  const text = nickname
    ? `${actor?.name} đã đặt biệt danh của ${who} là "${nickname}".`
    : `${actor?.name} đã xoá biệt danh của ${who}.`;
  res.json(await saveChange(conversation, req.userId, text));
});

/** Đổi màu chủ đề (mọi thành viên cùng thấy). */
conversationsRouter.patch('/conversations/:id/theme', validate(setThemeSchema), requireMember, requireNotBlocked, async (req, res) => {
  const { conversation } = res.locals;
  conversation.themeColor = req.body.color;
  const actor = await UserModel.findById(req.userId);
  res.json(await saveChange(conversation, req.userId, `${actor?.name} đã đổi màu chủ đề của cuộc trò chuyện.`));
});
