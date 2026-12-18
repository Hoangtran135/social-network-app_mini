import { Doc, getId, notEmpty } from './common';
import { userToJson } from './users';

// Cuộc trò chuyện và tin nhắn → JSON.

export function conversationToJson(c: Doc, lastMessage?: Doc, unreadCount = 0) {
  const participantIds = (c.participants || []).map(getId);
  return {
    id: getId(c),
    isGroup: c.isGroup,
    name: c.name,
    avatar: c.avatar,
    participants: (c.participants || []).map(userToJson),
    nicknames: c.nicknames ? Object.fromEntries(c.nicknames) : {},
    themeColor: c.themeColor,
    lastMessage: lastMessage ? messageToJson(lastMessage, participantIds) : undefined,
    unreadCount,
    updatedAt: c.updatedAt,
  };
}

/** isRead = mọi thành viên khác (trừ người gửi) đều đã đọc. */
export function messageToJson(m: Doc, participantIds: string[] = []) {
  const senderId = getId(m.sender);
  const readBy = new Set((m.readBy || []).map(getId));
  return {
    id: getId(m),
    conversationId: getId(m.conversation),
    kind: m.kind || 'text',
    senderId,
    senderName: m.sender?.name,
    senderAvatar: m.sender?.avatar,
    content: m.content,
    attachments: notEmpty(m.attachments),
    sharedPostId: m.sharedPostId ? getId(m.sharedPostId) : undefined,
    createdAt: m.createdAt,
    deliveredTo: (m.deliveredTo || []).map(getId),
    isRead: participantIds.filter((pid) => pid !== senderId).every((pid) => readBy.has(pid)),
    isRecalled: !!m.isRecalled,
    reactions: m.reactions?.size > 0 ? Object.fromEntries(m.reactions) : undefined,
  };
}
