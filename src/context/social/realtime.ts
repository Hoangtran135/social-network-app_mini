import { useEffect } from 'react';
import { Post, Comment, Story, Conversation, Message, FriendRequest, NotificationItem, User } from '../../types';
import { api } from '../../utils/api';
import { getSocket } from '../../utils/socket';
import { notificationPlain } from '../../utils/notificationText';
import { SocialStore } from './store';

// NHẬN SỰ KIỆN REALTIME từ server qua Socket.io (tên sự kiện khớp với server/routes/*).
// Mỗi sự kiện = một hàm cập nhật state tương ứng, để màn hình đổi ngay khi người khác thay đổi dữ liệu.

interface AccountActions {
  logout: () => void;
  refreshUser: () => Promise<unknown>;
}

export function useRealtime(store: SocialStore, myId: string | undefined, account: AccountActions) {
  useEffect(() => {
    if (!myId) return;
    const socket = getSocket();
    const { setMessages, setConversations, setTyping, typingTimers, conversationsRef, setFriends, setFollowing } = store;
    const { setNotifications, setFriendRequests, setSentFriendRequests, setPosts, setComments, setStories } = store;
    const { showToast, updatePosts, changeCommentsCount } = store;

    /** Bỏ một người khỏi danh sách "đang gõ" của hội thoại. */
    const stopTyping = (conversationId: string, userId: string) =>
      setTyping((prev) => ({ ...prev, [conversationId]: (prev[conversationId] || []).filter((u) => u !== userId) }));

    /** Đưa một người lên đầu danh sách (không trùng lặp). */
    const putFirst = (user: User) => (list: User[]) => [user, ...list.filter((f) => f.id !== user.id)];

    const handlers: Record<string, Parameters<typeof socket.on>[1]> = {
      // ----- Tin nhắn -----
      'message:new': ({ conversationId, message }: { conversationId: string; message: Message }) => {
        // Chỉ cập nhật tin nhắn nếu hội thoại đó đang được mở (đã tải tin nhắn)
        setMessages((prev) => {
          if (!prev[conversationId]) return prev;
          const list = prev[conversationId];
          const exists = list.some((m) => m.id === message.id);
          return { ...prev, [conversationId]: exists ? list.map((m) => (m.id === message.id ? message : m)) : [...list, message] };
        });
        const fromOther = message.senderId !== myId;
        if (fromOther && message.kind !== 'system') {
          socket.emit('message:delivered', { conversationId, messageId: message.id }); // báo cho người gửi: tin đã về tới máy mình
          stopTyping(conversationId, message.senderId); // họ gửi xong thì thôi "đang gõ"
        }
        // Người chưa từng nhắn (vd người lạ chưa kết bạn) gửi tin đầu tiên → hội thoại chưa có trong danh sách → tải lại danh sách
        if (!conversationsRef.current.some((c) => c.id === conversationId)) {
          api
            .get<{ conversations: Conversation[] }>('/messages/conversations')
            .then((d) => setConversations(d.conversations))
            .catch(() => {});
        }
        const unreadIncrease = fromOther ? 1 : 0;
        setConversations((list) =>
          list.map((c) => (c.id === conversationId ? { ...c, lastMessage: message, updatedAt: message.createdAt, unreadCount: c.unreadCount + unreadIncrease } : c))
        );
        if (fromOther && !message.isRecalled) showToast(`${message.senderName}: ${message.content || 'Đã gửi một tệp đính kèm'}`, 'info', undefined, { conversationId });
      },

      // Người khác bắt đầu / ngừng gõ trong hội thoại (tự tắt sau 5 giây nếu không có tín hiệu mới)
      typing: ({ conversationId, userId, isTyping }: { conversationId: string; userId: string; isTyping: boolean }) => {
        const key = `${conversationId}:${userId}`;
        clearTimeout(typingTimers.current[key]);
        setTyping((prev) => {
          const others = (prev[conversationId] || []).filter((u) => u !== userId);
          return { ...prev, [conversationId]: isTyping ? [...others, userId] : others };
        });
        if (isTyping) typingTimers.current[key] = setTimeout(() => stopTyping(conversationId, userId), 5000);
      },

      // Người nhận báo đã nhận tin của mình
      'message:delivered': ({ conversationId, messageId, userId }: { conversationId: string; messageId: string; userId: string }) =>
        setMessages((prev) => {
          if (!prev[conversationId]) return prev;
          const markDelivered = (m: Message) => (m.id === messageId ? { ...m, deliveredTo: [...new Set([...(m.deliveredTo || []), userId])] } : m);
          return { ...prev, [conversationId]: prev[conversationId].map(markDelivered) };
        }),

      // Người kia đổi biệt danh / màu chủ đề → cập nhật ngay, giữ nguyên tin cuối và số chưa đọc của mình
      'conversation:update': ({ conversation }: { conversation: Conversation }) =>
        setConversations((list) =>
          list.map((c) => (c.id === conversation.id ? { ...c, nicknames: conversation.nicknames, themeColor: conversation.themeColor, name: conversation.name, avatar: conversation.avatar } : c))
        ),

      // Ai đó online / offline → cập nhật trạng thái ở danh sách bạn bè, đang theo dõi và các hội thoại
      'presence:update': ({ userId, isOnline, lastActive }: { userId: string; isOnline: boolean; lastActive?: string }) => {
        const patch = (u: User) => (u.id === userId ? { ...u, isOnline, lastActive } : u);
        setFriends((list) => list.map(patch));
        setFollowing((list) => list.map(patch));
        setConversations((list) => list.map((c) => ({ ...c, participants: c.participants.map(patch) })));
      },

      // ----- Thông báo -----
      'notification:new': (notif: NotificationItem) => {
        setNotifications((list) => [notif, ...list]);
        showToast(notificationPlain(notif), 'info', undefined, { notification: notif });
        if (notif.type === 'friend_accept') {
          setSentFriendRequests((list) => list.filter((r) => r.receiverId !== notif.actor.id));
          setFriends(putFirst(notif.actor));
          setFollowing(putFirst(notif.actor)); // kết bạn = tự động theo dõi nhau
        }
        // Thông báo không kèm lời mời → tải lại danh sách để có id lời mời (dùng cho nút Chấp nhận / Từ chối)
        if (notif.type === 'friend_request') {
          api
            .get<{ requests: FriendRequest[] }>('/friends/requests')
            .then((d) => setFriendRequests(d.requests))
            .catch(() => {});
        }
      },
      // Đã đọc thông báo ở tab / thiết bị khác của mình → tắt chấm chưa đọc ở đây
      'notifications:read': ({ id }: { id?: string }) => setNotifications((list) => list.map((n) => (!id || n.id === id ? { ...n, isRead: true } : n))),

      // ----- Bài viết, bình luận -----
      // Bài mới thì thêm lên đầu; bài đã có (vd bản "chờ duyệt" vừa được duyệt) thì thay bằng bản mới, giữ trạng thái "đã lưu" của mình
      'post:new': ({ post }: { post: Post }) =>
        setPosts((list) => {
          const exists = list.some((p) => p.id === post.id);
          if (!exists) return [post, ...list];
          return list.map((p) => (p.id === post.id ? { ...post, isSaved: p.isSaved } : p));
        }),
      // Dữ liệu gửi chung cho nhiều người không biết mình đã lưu bài chưa → giữ isSaved cũ
      // (thăm dò: dữ liệu chung không biết mình đã chọn gì → giữ myVotes cũ của mình)
      'post:update': ({ post }: { post: Post }) =>
        updatePosts((list) => list.map((p) => (p.id === post.id ? { ...post, isSaved: p.isSaved, poll: post.poll && { ...post.poll, myVotes: p.poll?.myVotes ?? [] } } : p))),
      'post:delete': ({ postId }: { postId: string }) => updatePosts((list) => list.filter((p) => p.id !== postId)),

      'comment:new': ({ postId, comment }: { postId: string; comment: Comment }) => {
        setComments((prev) => ({ ...prev, [postId]: [...(prev[postId] || []).filter((c) => c.id !== comment.id), comment] }));
        changeCommentsCount(postId, 1);
      },
      // Bình luận được sửa → thay nội dung mới (chỉ khi mình đang có danh sách bình luận của bài đó)
      'comment:update': ({ postId, comment }: { postId: string; comment: Comment }) =>
        setComments((prev) => (prev[postId] ? { ...prev, [postId]: prev[postId].map((c) => (c.id === comment.id ? comment : c)) } : prev)),
      'comment:delete': ({ postId, commentId }: { postId: string; commentId: string }) => {
        setComments((prev) => ({ ...prev, [postId]: (prev[postId] || []).filter((c) => c.id !== commentId) }));
        changeCommentsCount(postId, -1);
      },

      // ----- Story -----
      'story:new': ({ story }: { story: Story }) => setStories((list) => [story, ...list.filter((s) => s.id !== story.id)]),
      'story:delete': ({ storyId }: { storyId: string }) => setStories((list) => list.filter((s) => s.id !== storyId)),

      // ----- Bạn bè -----
      'friend-request:rejected': ({ requestId }: { requestId: string }) => setSentFriendRequests((list) => list.filter((r) => r.id !== requestId)),
      'friend-request:cancelled': ({ requestId }: { requestId: string }) => setFriendRequests((list) => list.filter((r) => r.id !== requestId)),
      'friend:removed': ({ userId }: { userId: string }) => setFriends((list) => list.filter((f) => f.id !== userId)),

      // ----- Tài khoản -----
      // Quản trị hệ thống khoá tài khoản này → đăng xuất ngay (trang đăng nhập sẽ hiện lý do khi đăng nhập lại)
      'account:banned': () => account.logout(),
      // Vừa được cấp / thu hồi quyền quản trị → tải lại thông tin để menu và trang /admin khớp ngay
      'account:role': () => void account.refreshUser(),
    };

    Object.entries(handlers).forEach(([event, handler]) => socket.on(event, handler));
    // Dọn dẹp khi đăng xuất, để không xử lý một sự kiện nhiều lần
    return () => Object.entries(handlers).forEach(([event, handler]) => socket.off(event, handler));
    // eslint-disable-next-line react-hooks/exhaustive-deps -- đăng ký sự kiện realtime một lần cho mỗi người đăng nhập; các hàm set của React không đổi
  }, [myId]);
}
