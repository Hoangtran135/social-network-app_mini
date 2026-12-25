import { Conversation, User } from '../types';

// Tên và ảnh hiển thị của một cuộc trò chuyện (danh sách đoạn chat, đầu cửa sổ chat):
//   chat 1-1            → người kia (ưu tiên biệt danh)
//   tin nhắn với trang  → người nhắn tới hiện tên + ảnh của trang; đội quản lý trang thấy "Tên khách · Tên trang"
//   nhóm chat           → tên và ảnh của nhóm

export interface ConversationLook {
  partner?: User; // người kia trong chat 1-1
  title: string;
  avatar?: string;
}

export function conversationLook(conversation: Conversation, meId?: string): ConversationLook {
  if (!conversation.isGroup) {
    const partner = conversation.participants.find((person) => person.id !== meId);
    return { partner, title: conversation.nicknames?.[partner?.id || ''] || partner?.name || '', avatar: partner?.avatar };
  }
  const { page, customerId } = conversation;
  if (page && customerId !== meId) {
    const customer = conversation.participants.find((person) => person.id === customerId);
    return { title: `${customer?.name ?? 'Khách'} · ${page.name}`, avatar: customer?.avatar };
  }
  return { title: conversation.name || '', avatar: conversation.avatar };
}
