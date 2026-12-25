import { Conversation, Message, User } from '../../types';
import { api } from '../../utils/api';
import { getSocket } from '../../utils/socket';
import { SocialStore } from './store';

// PHẦN TIN NHẮN: danh sách hội thoại, tin nhắn của từng hội thoại, "đang gõ…", gửi (có thể trả lời một tin) / sửa / thu hồi /
// xoá phía mình / thả cảm xúc / ghim, tạo chat 1-1 hoặc chat nhóm, biệt danh, màu chủ đề, gửi bài viết qua tin nhắn.
// Quản lý nhóm chat, tìm kiếm, kho tệp, tắt thông báo nằm ở chatTools.ts.

export const BASE = '/messages/conversations';

/** Server trả hội thoại đã cập nhật kèm tin nhắn hệ thống (vd "A đã đặt biệt danh..."). */
export interface ConversationChange {
  conversation: Conversation;
  systemMessage: Message;
}

export function chatPart(store: SocialStore) {
  const { conversations, setConversations, messages, setMessages, attempt, showToast, upsertMessage, updateMessage, setLastMessage } = store;

  /** Thêm hội thoại mới lên đầu danh sách và trả về id của nó. */
  const addConversation = (conversation: Conversation) => {
    setConversations((list) => [conversation, ...list.filter((c) => c.id !== conversation.id)]);
    return conversation.id;
  };

  return {
    conversations,
    messages,
    typingIn: store.typing,

    /** Báo cho người khác trong hội thoại biết mình đang gõ / ngừng gõ. */
    sendTyping: (conversationId: string, isTyping: boolean) => {
      getSocket().emit('typing', { conversationId, isTyping });
    },

    /** Tải tin nhắn của hội thoại (server đồng thời đánh dấu đã đọc → số chưa đọc về 0). */
    loadMessages: async (conversationId: string) => {
      try {
        const data = await api.get<{ messages: Message[] }>(`${BASE}/${conversationId}/messages`);
        setMessages((prev) => ({ ...prev, [conversationId]: data.messages }));
        setConversations((list) => list.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)));
      } catch {
        // lỗi thì giữ nguyên, lần mở cửa sổ sau sẽ tải lại
      }
    },

    /** Cửa sổ chat đang mở mà có tin mới tới → đánh dấu đã đọc (người gửi thấy "Đã xem"). */
    markConversationRead: (conversationId: string) => {
      setConversations((list) => list.map((c) => (c.id === conversationId ? { ...c, unreadCount: 0 } : c)));
      api.post(`${BASE}/${conversationId}/read`).catch(() => {});
    },

    /** Gửi tin nhắn (replyToId = trả lời một tin). Trả về true nếu thành công (nơi gọi dựa vào đó để giữ lại nội dung khi lỗi). */
    sendMessage: (conversationId: string, content: string, attachments?: Message['attachments'], replyToId?: string) =>
      attempt(async () => {
        const body = { content, attachments, replyToId };
        const { message } = await api.post<{ message: Message }>(`${BASE}/${conversationId}/messages`, body);
        upsertMessage(conversationId, message);
        setLastMessage(conversationId, message);
        return true;
      }, 'Không thể gửi tin nhắn.'),

    sharePostToChat: (conversationId: string, postId: string) =>
      attempt(async () => {
        const { message } = await api.post<{ message: Message }>(`${BASE}/${conversationId}/share-post`, { postId });
        upsertMessage(conversationId, message);
        setLastMessage(conversationId, message);
        showToast('Đã gửi bài viết qua tin nhắn!');
        return true;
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
        updateMessage(conversationId, message);
        // tin đang ghim bị thu hồi thì server đã bỏ ghim
        const unpin = (c: Conversation) => (c.id === conversationId && c.pinnedMessage?.id === messageId ? { ...c, pinnedMessage: undefined } : c);
        setConversations((list) => list.map(unpin));
      }, 'Không thể thu hồi tin nhắn.'),

    /** Sửa nội dung tin của mình. Trả về true nếu thành công. */
    editMessage: (conversationId: string, messageId: string, content: string) =>
      attempt(async () => {
        const { message } = await api.patch<{ message: Message }>(`${BASE}/${conversationId}/messages/${messageId}`, { content });
        updateMessage(conversationId, message);
        setConversations((list) => list.map((c) => (c.lastMessage?.id === messageId ? { ...c, lastMessage: message } : c)));
        return true;
      }, 'Không thể sửa tin nhắn.'),

    /** Ghim / bỏ ghim một tin (ghim tin đang ghim = bỏ ghim). */
    togglePinMessage: (conversationId: string, messageId: string) =>
      attempt(async () => {
        const d = await api.post<ConversationChange>(`${BASE}/${conversationId}/messages/${messageId}/pin`);
        setConversations((list) => list.map((c) => (c.id === conversationId ? { ...c, pinnedMessage: d.conversation.pinnedMessage } : c)));
        upsertMessage(conversationId, d.systemMessage);
      }, 'Không thể ghim tin nhắn.'),

    reactToMessage: (conversationId: string, messageId: string, emoji: string) =>
      attempt(async () => {
        const { message } = await api.post<{ message: Message }>(`${BASE}/${conversationId}/messages/${messageId}/react`, { emoji });
        updateMessage(conversationId, message);
      }, 'Không thể thả cảm xúc.'),

    /** Lấy chat 1-1 với một người (có sẵn thì dùng luôn, chưa có thì tạo); trả về id hội thoại, hoặc undefined nếu không tạo được (vd đã bị chặn). */
    getOrCreateConversation: (user: User) =>
      attempt(async () => {
        const existing = conversations.find((c) => !c.isGroup && c.participants.some((p) => p.id === user.id));
        if (existing) return existing.id;
        const { conversation } = await api.post<{ conversation: Conversation }>(BASE, { participantId: user.id });
        return addConversation(conversation);
      }, 'Không thể mở cuộc trò chuyện.'),

    /** Tạo nhóm chat; trả về id hội thoại, hoặc undefined nếu lỗi. */
    createGroupChat: (members: User[], name: string) =>
      attempt(async () => {
        const { conversation } = await api.post<{ conversation: Conversation }>(BASE, { participantIds: members.map((m) => m.id), name });
        return addConversation(conversation);
      }, 'Không thể tạo nhóm chat.'),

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
