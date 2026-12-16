import { Conversation, Message, User } from '../../types';
import { api } from '../../utils/api';
import { getSocket } from '../../utils/socket';
import { SocialStore } from './store';

// PHẦN TIN NHẮN: danh sách hội thoại, tin nhắn của từng hội thoại, "đang gõ…", gửi / thu hồi / xoá phía mình / thả cảm xúc,
// tạo chat 1-1 hoặc chat nhóm, biệt danh, màu chủ đề, gửi bài viết qua tin nhắn.

const BASE = '/messages/conversations';

/** Server trả hội thoại đã cập nhật kèm tin nhắn hệ thống (vd "A đã đặt biệt danh..."). */
interface ConversationChange {
  conversation: Conversation;
  systemMessage: Message;
}

export function chatPart(store: SocialStore) {
  const { conversations, setConversations, messages, setMessages, attempt, showToast, upsertMessage, setLastMessage } = store;

  /** Thêm hội thoại mới lên đầu danh sách và trả về id của nó. */
  const addConversation = (conversation: Conversation) => {
    setConversations((list) => [conversation, ...list]);
    return conversation.id;
  };

  return {
    conversations,
    messages,
    typingIn: store.typing,

    /** Báo cho người khác trong hội thoại biết mình đang gõ / ngừng gõ. */
    sendTyping: (conversationId: string, isTyping: boolean) => void getSocket().emit('typing', { conversationId, isTyping }),

    /** Tải tin nhắn của hội thoại (server đồng thời đánh dấu đã đọc → số chưa đọc về 0). */
    loadMessages: async (conversationId: string) => {
      const d = await api.get<{ messages: Message[] }>(`${BASE}/${conversationId}/messages`).catch(() => null);
      if (!d) return;
      setMessages((prev) => ({ ...prev, [conversationId]: d.messages }));
      setConversations((list) => list.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)));
    },

    sendMessage: (conversationId: string, content: string, attachments?: Message['attachments']) =>
      attempt(async () => {
        const { message } = await api.post<{ message: Message }>(`${BASE}/${conversationId}/messages`, { content, attachments });
        upsertMessage(conversationId, message);
        setLastMessage(conversationId, message);
      }, 'Không thể gửi tin nhắn.'),

    sharePostToChat: (conversationId: string, postId: string) =>
      attempt(async () => {
        const { message } = await api.post<{ message: Message }>(`${BASE}/${conversationId}/share-post`, { postId });
        upsertMessage(conversationId, message);
        setLastMessage(conversationId, message);
        showToast('Đã gửi bài viết qua tin nhắn!');
      }, 'Không thể chia sẻ bài viết.'),

    /** "Xoá với tôi": ẩn tin nhắn phía mình, người khác vẫn thấy. */
    deleteMessageForMe: (conversationId: string, messageId: string) =>
      attempt(async () => {
        await api.post(`${BASE}/${conversationId}/messages/${messageId}/delete-for-me`);
        const rest = (messages[conversationId] || []).filter((m) => m.id !== messageId);
        setMessages((prev) => ({ ...prev, [conversationId]: rest }));
        // Tin bị ẩn đang là tin cuối → tin cuối mới là tin còn lại gần nhất
        setConversations((list) => list.map((c) => (c.id === conversationId && c.lastMessage?.id === messageId ? { ...c, lastMessage: rest.at(-1) } : c)));
      }, 'Không thể xoá tin nhắn.'),

    /** Thu hồi: server trả về bản tin nhắn đã thu hồi (không xoá hẳn). */
    recallMessage: (conversationId: string, messageId: string) =>
      attempt(async () => {
        const { message } = await api.delete<{ message: Message }>(`${BASE}/${conversationId}/messages/${messageId}`);
        upsertMessage(conversationId, message);
      }, 'Không thể thu hồi tin nhắn.'),

    reactToMessage: (conversationId: string, messageId: string, emoji: string) =>
      attempt(async () => {
        const { message } = await api.post<{ message: Message }>(`${BASE}/${conversationId}/messages/${messageId}/react`, { emoji });
        upsertMessage(conversationId, message);
      }, 'Không thể thả cảm xúc.'),

    /** Lấy chat 1-1 với một người (có sẵn thì dùng luôn, chưa có thì tạo); trả về id hội thoại. */
    getOrCreateConversation: async (user: User) => {
      const existing = conversations.find((c) => !c.isGroup && c.participants.some((p) => p.id === user.id));
      if (existing) return existing.id;
      const { conversation } = await api.post<{ conversation: Conversation }>(BASE, { participantId: user.id });
      return addConversation(conversation);
    },

    createGroupChat: async (members: User[], name: string) => {
      const { conversation } = await api.post<{ conversation: Conversation }>(BASE, { participantIds: members.map((m) => m.id), name });
      return addConversation(conversation);
    },

    /** Đặt biệt danh (chuỗi rỗng = xoá). */
    setNickname: (conversationId: string, userId: string, nickname: string) =>
      attempt(async () => {
        const d = await api.patch<ConversationChange>(`${BASE}/${conversationId}/nickname`, { userId, nickname });
        setConversations((list) => list.map((c) => (c.id === conversationId ? d.conversation : c)));
        upsertMessage(conversationId, d.systemMessage);
      }, 'Không thể cập nhật biệt danh.'),

    /** Đổi màu chủ đề của cuộc trò chuyện (mọi thành viên cùng thấy). */
    setChatTheme: (conversationId: string, color: string) =>
      attempt(async () => {
        const d = await api.patch<ConversationChange>(`${BASE}/${conversationId}/theme`, { color });
        setConversations((list) => list.map((c) => (c.id === conversationId ? { ...c, themeColor: d.conversation.themeColor } : c)));
        upsertMessage(conversationId, d.systemMessage);
      }, 'Không thể đổi màu chủ đề.'),
  };
}
