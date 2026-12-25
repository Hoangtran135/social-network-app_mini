import { Conversation, Message, MessageAttachment, User } from '../../types';
import { api } from '../../utils/api';
import { SocialStore } from './store';
import { BASE, ConversationChange } from './chat';

// CÔNG CỤ CỦA CUỘC TRÒ CHUYỆN: tìm tin nhắn, kho ảnh / tệp / ghi âm, tắt thông báo,
// và quản lý nhóm chat (đổi tên / ảnh, thêm / xoá thành viên, rời nhóm).

/** Một tệp trong kho của cuộc trò chuyện. */
export interface ChatMediaItem {
  type: MessageAttachment['type'];
  url: string;
  name: string;
  messageId: string;
  senderName?: string;
  createdAt: string;
}

export function chatToolsPart(store: SocialStore, myId?: string) {
  const { setConversations, setMessages, attempt, showToast, upsertMessage } = store;

  /** Thay hội thoại bằng bản server vừa trả về, giữ tin cuối và số chưa đọc đang có trên máy. */
  const applyChange = (conversationId: string, change: ConversationChange) => {
    setConversations((list) =>
      list.map((c) => (c.id === conversationId ? { ...change.conversation, lastMessage: c.lastMessage, unreadCount: c.unreadCount } : c))
    );
    upsertMessage(conversationId, change.systemMessage);
  };

  /** Bỏ hẳn một hội thoại khỏi máy (đã rời nhóm / bị xoá khỏi nhóm). */
  const forgetConversation = (conversationId: string) => {
    setConversations((list) => list.filter((c) => c.id !== conversationId));
    setMessages((prev) => {
      const rest = { ...prev };
      delete rest[conversationId];
      return rest;
    });
  };

  /**
   * Gọi API trả về { conversation } (chat chung của nhóm, tin nhắn với trang) rồi đưa hội thoại lên đầu danh sách.
   * Đã có trên máy thì giữ tin cuối và số chưa đọc. Trả về id hội thoại.
   */
  const openFromServer = async (path: string) => {
    const { conversation } = await api.post<{ conversation: Conversation }>(path);
    setConversations((list) => {
      const old = list.find((c) => c.id === conversation.id);
      const fresh = old ? { ...conversation, lastMessage: old.lastMessage, unreadCount: old.unreadCount } : conversation;
      return [fresh, ...list.filter((c) => c.id !== conversation.id)];
    });
    return conversation.id;
  };

  return {
    forgetConversation,

    /** Tìm tin nhắn trong cuộc trò chuyện (mới nhất trước). Lỗi → danh sách rỗng. */
    searchMessages: async (conversationId: string, query: string) => {
      try {
        const data = await api.get<{ messages: Message[] }>(`${BASE}/${conversationId}/messages/search?q=${encodeURIComponent(query)}`);
        return data.messages;
      } catch {
        return [];
      }
    },

    /** Các ảnh, video, tệp, ghi âm đã gửi trong cuộc trò chuyện. Lỗi → null. */
    loadChatMedia: async (conversationId: string) => {
      try {
        const data = await api.get<{ media: ChatMediaItem[] }>(`${BASE}/${conversationId}/media`);
        return data.media;
      } catch {
        return null;
      }
    },

    /** Tắt / bật thông báo của cuộc trò chuyện (chỉ với mình). */
    setChatMuted: (conversationId: string, muted: boolean) =>
      attempt(async () => {
        await api.post(`${BASE}/${conversationId}/mute`, { muted });
        const me = myId || '';
        setConversations((list) =>
          list.map((c) => {
            if (c.id !== conversationId) return c;
            const others = (c.mutedBy || []).filter((id) => id !== me);
            return { ...c, mutedBy: muted ? [...others, me] : others };
          })
        );
        showToast(muted ? 'Đã tắt thông báo cuộc trò chuyện.' : 'Đã bật lại thông báo.', 'info');
      }, 'Không thể đổi cài đặt thông báo.'),

    /** Đổi tên và / hoặc ảnh của nhóm chat. Trả về true nếu thành công. */
    updateGroupChat: (conversationId: string, changes: { name?: string; avatar?: string }) =>
      attempt(async () => {
        applyChange(conversationId, await api.patch<ConversationChange>(`${BASE}/${conversationId}`, changes));
        return true;
      }, 'Không thể cập nhật nhóm chat.'),

    /** Thêm người vào nhóm chat. Trả về true nếu thành công. */
    addChatMembers: (conversationId: string, users: User[]) =>
      attempt(async () => {
        const userIds = users.map((user) => user.id);
        applyChange(conversationId, await api.post<ConversationChange>(`${BASE}/${conversationId}/members`, { userIds }));
        return true;
      }, 'Không thể thêm thành viên.'),

    /** Người tạo nhóm chat xoá một thành viên. */
    removeChatMember: (conversationId: string, userId: string) =>
      attempt(async () => {
        applyChange(conversationId, await api.delete<ConversationChange>(`${BASE}/${conversationId}/members/${userId}`));
      }, 'Không thể xoá thành viên.'),

    /** Rời nhóm chat: cuộc trò chuyện biến khỏi danh sách của mình. Trả về true nếu thành công. */
    leaveGroupChat: (conversationId: string) =>
      attempt(async () => {
        await api.post(`${BASE}/${conversationId}/leave`);
        forgetConversation(conversationId);
        showToast('Bạn đã rời nhóm chat.', 'info');
        return true;
      }, 'Không thể rời nhóm chat.'),

    /** Mở chat chung của một nhóm (server tạo nếu chưa có). Trả về id hội thoại, hoặc undefined nếu lỗi. */
    openGroupChat: (groupId: string) => attempt(() => openFromServer(`/groups/${groupId}/chat`), 'Không thể mở chat nhóm.'),

    /** Mở cuộc trò chuyện với một trang (nhắn tin cho trang). Trả về id hội thoại, hoặc undefined nếu lỗi. */
    messagePage: (pageId: string) => attempt(() => openFromServer(`/pages/${pageId}/message`), 'Không thể nhắn tin cho trang.'),
  };
}
