import { Doc, getId, notEmpty } from './common';
import { userToJson } from './users';

// Cuộc trò chuyện và tin nhắn → JSON.

/** Chỉ là id (chưa populate) thì không có thông tin gì thêm để hiện → bỏ qua. */
function isPopulated(value: unknown): value is Doc {
  return !!value && typeof value === 'object' && 'content' in (value as object);
}

/** Bản rút gọn của một tin nhắn để trích dẫn (tin được trả lời, tin được ghim). */
function quoteOf(m: Doc) {
  return {
    id: getId(m),
    senderId: getId(m.sender),
    senderName: m.sender?.name,
    content: m.isRecalled ? '' : m.content,
    hasAttachment: !m.isRecalled && (m.attachments?.length ?? 0) > 0,
    isRecalled: !!m.isRecalled,
  };
}

export function conversationToJson(c: Doc, lastMessage?: Doc, unreadCount = 0) {
  const participantIds = (c.participants || []).map(getId);
  const page = c.page && typeof c.page === 'object' && 'name' in c.page ? { id: getId(c.page), name: c.page.name, avatar: c.page.avatar } : undefined;
  return {
    id: getId(c),
    isGroup: c.isGroup,
    name: c.name,
    avatar: c.avatar,
    participants: (c.participants || []).map(userToJson),
    nicknames: c.nicknames ? Object.fromEntries(c.nicknames) : {},
    themeColor: c.themeColor,
    createdById: c.createdBy ? getId(c.createdBy) : undefined,
    pinnedMessage: isPopulated(c.pinnedMessage) ? quoteOf(c.pinnedMessage) : undefined,
    mutedBy: (c.mutedBy || []).map(getId),
    groupId: c.group ? getId(c.group) : undefined,
    page,
    customerId: c.customer ? getId(c.customer) : undefined,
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
    replyTo: isPopulated(m.replyTo) ? quoteOf(m.replyTo) : undefined,
    editedAt: m.editedAt,
    createdAt: m.createdAt,
    deliveredTo: (m.deliveredTo || []).map(getId),
    isRead: participantIds.filter((pid) => pid !== senderId).every((pid) => readBy.has(pid)),
    isRecalled: !!m.isRecalled,
    reactions: m.reactions?.size > 0 ? Object.fromEntries(m.reactions) : undefined,
  };
}
