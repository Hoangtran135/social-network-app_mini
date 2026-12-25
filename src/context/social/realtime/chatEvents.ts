import { Socket } from 'socket.io-client';
import { Conversation, Message, User } from '../../../types';
import { api } from '../../../utils/api';
import { messagePreview } from '../../../utils/messagePreview';
import { SocialStore } from '../store';
import { EventHandlers } from './types';

const TYPING_TIMEOUT_MS = 5000; // không nhận thêm tín hiệu "đang gõ" trong 5 giây thì coi như người đó đã ngừng gõ

/** Sự kiện về tin nhắn và trạng thái online. socket dùng để báo ngược lại cho server "tin đã về tới máy mình". */
export function chatEvents(store: SocialStore, myId: string, socket: Socket): EventHandlers {
  const { setMessages, setConversations, setTyping, typingTimers, conversationsRef } = store;
  const { setFriends, setFollowing, showToast, updateMessage } = store;

  /** Bỏ một người khỏi danh sách "đang gõ" của hội thoại. */
  const stopTyping = (conversationId: string, userId: string) => {
    setTyping((prev) => {
      const others = (prev[conversationId] || []).filter((id) => id !== userId);
      return { ...prev, [conversationId]: others };
    });
  };

  /** Thêm tin vào hội thoại (tin đã có thì thay bằng bản mới). Chỉ làm khi hội thoại đó đã được mở (đã tải tin). */
  const addMessage = (conversationId: string, message: Message) => {
    setMessages((prev) => {
      const list = prev[conversationId];
      if (!list) return prev;
      const exists = list.some((item) => item.id === message.id);
      const newList = exists ? list.map((item) => (item.id === message.id ? message : item)) : [...list, message];
      return { ...prev, [conversationId]: newList };
    });
  };

  /** Người chưa từng nhắn (vd người lạ chưa kết bạn) gửi tin đầu tiên → hội thoại chưa có trong danh sách → tải lại danh sách. */
  const reloadConversationsIfNew = async (conversationId: string) => {
    const isKnown = conversationsRef.current.some((conversation) => conversation.id === conversationId);
    if (isKnown) return;
    try {
      const data = await api.get<{ conversations: Conversation[] }>('/messages/conversations');
      setConversations(data.conversations);
    } catch {
      // lỗi thì thôi, lần tải sau sẽ có
    }
  };

  /** Cập nhật tin cuối, thời gian và số tin chưa đọc của hội thoại trong danh sách. */
  const updateConversationPreview = (conversationId: string, message: Message, unreadIncrease: number) => {
    setConversations((list) =>
      list.map((conversation) => {
        if (conversation.id !== conversationId) return conversation;
        const unreadCount = conversation.unreadCount + unreadIncrease;
        return { ...conversation, lastMessage: message, updatedAt: message.createdAt, unreadCount };
      })
    );
  };

  return {
    'message:new': ({ conversationId, message }: { conversationId: string; message: Message }) => {
      addMessage(conversationId, message);
      const fromOther = message.senderId !== myId;
      if (fromOther && message.kind !== 'system') {
        socket.emit('message:delivered', { conversationId, messageId: message.id }); // báo người gửi: tin đã về tới máy mình
        stopTyping(conversationId, message.senderId); // họ gửi xong thì thôi "đang gõ"
      }
      reloadConversationsIfNew(conversationId);
      updateConversationPreview(conversationId, message, fromOther ? 1 : 0);
      // Cuộc trò chuyện đã tắt thông báo thì vẫn nhận tin, chỉ không hiện thông báo nổi
      const conversation = conversationsRef.current.find((item) => item.id === conversationId);
      const isMuted = !!conversation?.mutedBy?.includes(myId);
      if (fromOther && !isMuted) {
        // Tin hệ thống ("A đã đổi màu chủ đề...") không có người gửi nên chỉ hiện nội dung
        const notice = message.kind === 'system' ? message.content : `${message.senderName}: ${messagePreview(message)}`;
        showToast(notice, 'info', undefined, { conversationId });
      }
    },

    // Tin cũ vừa được thả cảm xúc / sửa / thu hồi
    'message:update': ({ conversationId, message }: { conversationId: string; message: Message }) => {
      updateMessage(conversationId, message);
    },

    // Người kia vừa đọc → tin của mình chuyển sang "Đã xem" ngay. Nhóm chat phải MỌI người đọc mới là đã xem nên chờ lần tải sau.
    'message:read': ({ conversationId }: { conversationId: string }) => {
      const conversation = conversationsRef.current.find((item) => item.id === conversationId);
      if (!conversation || conversation.isGroup) return;
      const markRead = (message: Message) => (message.senderId === myId ? { ...message, isRead: true } : message);
      setMessages((prev) => {
        if (!prev[conversationId]) return prev;
        return { ...prev, [conversationId]: prev[conversationId].map(markRead) };
      });
    },

    // Người khác bắt đầu / ngừng gõ trong hội thoại (tự tắt sau 5 giây nếu không có tín hiệu mới)
    typing: ({ conversationId, userId, isTyping }: { conversationId: string; userId: string; isTyping: boolean }) => {
      const timerKey = `${conversationId}:${userId}`;
      clearTimeout(typingTimers.current[timerKey]);
      setTyping((prev) => {
        const others = (prev[conversationId] || []).filter((id) => id !== userId);
        return { ...prev, [conversationId]: isTyping ? [...others, userId] : others };
      });
      if (isTyping) typingTimers.current[timerKey] = setTimeout(() => stopTyping(conversationId, userId), TYPING_TIMEOUT_MS);
    },

    // Người nhận báo đã nhận tin của mình → thêm họ vào danh sách "đã nhận" của tin đó (không trùng lặp)
    'message:delivered': ({ conversationId, messageId, userId }: { conversationId: string; messageId: string; userId: string }) => {
      const markDelivered = (message: Message) => {
        if (message.id !== messageId) return message;
        const deliveredTo = [...new Set([...(message.deliveredTo || []), userId])];
        return { ...message, deliveredTo };
      };
      setMessages((prev) => {
        if (!prev[conversationId]) return prev;
        return { ...prev, [conversationId]: prev[conversationId].map(markDelivered) };
      });
    },

    // Người kia đổi biệt danh / màu chủ đề / tên, ảnh nhóm / thành viên / tin ghim → cập nhật ngay,
    // giữ nguyên tin cuối, số chưa đọc và cài đặt tắt thông báo của mình. Vừa được thêm vào nhóm chat → thêm vào danh sách.
    'conversation:update': ({ conversation: changed }: { conversation: Conversation }) => {
      setConversations((list) => {
        const isKnown = list.some((conversation) => conversation.id === changed.id);
        if (!isKnown) return [{ ...changed, unreadCount: 0 }, ...list];
        return list.map((conversation) => {
          if (conversation.id !== changed.id) return conversation;
          const { nicknames, themeColor, name, avatar, participants, pinnedMessage, createdById } = changed;
          return { ...conversation, nicknames, themeColor, name, avatar, participants, pinnedMessage, createdById };
        });
      });
    },

    // Mình bị xoá khỏi nhóm chat → cuộc trò chuyện biến khỏi danh sách (và cửa sổ chat đang mở tự đóng)
    'conversation:remove': ({ conversationId }: { conversationId: string }) => {
      setConversations((list) => list.filter((conversation) => conversation.id !== conversationId));
      setMessages((prev) => {
        const rest = { ...prev };
        delete rest[conversationId];
        return rest;
      });
    },

    // Ai đó online / offline → cập nhật trạng thái ở danh sách bạn bè, đang theo dõi và các hội thoại
    'presence:update': ({ userId, isOnline, lastActive }: { userId: string; isOnline: boolean; lastActive?: string }) => {
      const updatePerson = (user: User) => (user.id === userId ? { ...user, isOnline, lastActive } : user);
      setFriends((list) => list.map(updatePerson));
      setFollowing((list) => list.map(updatePerson));
      setConversations((list) =>
        list.map((conversation) => ({ ...conversation, participants: conversation.participants.map(updatePerson) }))
      );
    },
  };
}
