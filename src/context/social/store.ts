import { useEffect, useRef, useState } from 'react';
import { Post, Comment, Story, Conversation, Message, FriendRequest, NotificationItem, User } from '../../types';
import { ApiError } from '../../utils/api';

// KHO STATE của SocialContext: toàn bộ useState + vài hàm tiện ích dùng chung.
// Các file khác trong thư mục này nhận "store" để đọc / sửa state:
//   posts.ts, comments.ts, stories.ts, friends.ts, chat.ts, community.ts, reels.ts, notifications.ts  → dữ liệu + hàm thao tác của từng phần
//   effects.ts → tải dữ liệu khi đăng nhập, ẩn người bị chặn;  realtime.ts → nhận sự kiện Socket.io

export type ToastType = 'success' | 'error' | 'info';
export type LoadStatus = 'loading' | 'ready' | 'error';
export interface ToastAction {
  label: string;
  onClick: () => void;
}
/** Toast bấm được: mở đúng thông báo, hoặc mở cửa sổ chat của tin nhắn mới. */
export interface ToastTarget {
  notification?: NotificationItem;
  conversationId?: string;
}
interface ToastState extends ToastTarget {
  message: string;
  type: ToastType;
  action?: ToastAction;
}

export function useSocialStore() {
  // ----- Bài viết -----
  const [posts, setPosts] = useState<Post[]>([]);
  const [postsStatus, setPostsStatus] = useState<LoadStatus>('loading'); // trạng thái tải bảng tin lần đầu
  const [hasMorePosts, setHasMorePosts] = useState(true);
  const [isLoadingMorePosts, setIsLoadingMorePosts] = useState(false);
  const [memoryPosts, setMemoryPosts] = useState<Post[]>([]); // trang Kỷ niệm
  const [tagPosts, setTagPosts] = useState<Post[]>([]); // bài của trang #hashtag đang mở
  const [forYouPosts, setForYouPosts] = useState<Post[]>([]); // bảng tin "Dành cho bạn" (xếp theo sở thích)
  const [forYouStatus, setForYouStatus] = useState<LoadStatus>('loading');
  const [hasMoreForYou, setHasMoreForYou] = useState(false);

  // ----- Bình luận, story -----
  const [comments, setComments] = useState<Record<string, Comment[]>>({}); // { postId: [bình luận] }
  const [stories, setStories] = useState<Story[]>([]);

  // ----- Bạn bè, theo dõi -----
  const [friends, setFriends] = useState<User[]>([]);
  const [friendsStatus, setFriendsStatus] = useState<LoadStatus>('loading'); // bạn bè + lời mời
  const [friendRequests, setFriendRequests] = useState<FriendRequest[]>([]); // lời mời gửi đến mình
  const [sentFriendRequests, setSentFriendRequests] = useState<FriendRequest[]>([]); // lời mời mình đã gửi
  const [following, setFollowing] = useState<User[]>([]); // người mình theo dõi (không cần là bạn bè)

  // ----- Tin nhắn -----
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [messages, setMessages] = useState<Record<string, Message[]>>({}); // { conversationId: [tin nhắn] }
  const [typing, setTyping] = useState<Record<string, string[]>>({}); // { conversationId: [id người đang gõ] }
  const typingTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const conversationsRef = useRef(conversations); // bản mới nhất của danh sách hội thoại, để trình nghe socket không đọc phải bản cũ
  conversationsRef.current = conversations;

  // ----- Thông báo, toast -----
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [notificationsStatus, setNotificationsStatus] = useState<LoadStatus>('loading');
  const [hasMoreNotifications, setHasMoreNotifications] = useState(true);
  const [toast, setToast] = useState<ToastState | null>(null);

  // ---------- Hàm tiện ích dùng chung ----------

  /** action = nút trên toast (vd "Hoàn tác"); target = toast bấm được. Toast bấm được hiện lâu hơn để kịp bấm. */
  const showToast = (message: string, type: ToastType = 'success', action?: ToastAction, target?: ToastTarget) => {
    setToast({ message, type, action, ...target });
  };

  // Tự tắt toast sau vài giây (toast có nút / bấm được thì hiện lâu hơn).
  // Effect chạy lại mỗi khi có toast mới → React huỷ hẹn giờ của toast cũ, nên toast cũ không tắt nhầm toast mới;
  // khi component bị gỡ (vd đăng xuất, test kết thúc) hẹn giờ cũng bị huỷ, không còn cập nhật state sau đó.
  useEffect(() => {
    if (!toast) return;
    const clickable = toast.action || toast.notification || toast.conversationId;
    const timer = setTimeout(() => setToast(null), clickable ? 6000 : 3500);
    return () => clearTimeout(timer);
  }, [toast]);

  // Khi component bị gỡ: huỷ các hẹn giờ "đang gõ…" còn chờ
  useEffect(() => {
    const timers = typingTimers.current;
    return () => Object.values(timers).forEach((timer) => clearTimeout(timer));
  }, []);

  /** Chạy một thao tác; lỗi thì hiện toast đỏ (ưu tiên câu báo lỗi của server). Trả về kết quả, hoặc undefined nếu lỗi. */
  async function attempt<T>(action: () => Promise<T>, errorText: string): Promise<T | undefined> {
    try {
      return await action();
    } catch (err) {
      showToast(err instanceof ApiError ? err.message : errorText, 'error');
    }
  }

  /** Sửa bài viết ở MỌI danh sách bài (bảng tin, Kỷ niệm, hashtag, "Dành cho bạn") vì một bài có thể nằm ở nhiều nơi. */
  const updatePosts = (change: (list: Post[]) => Post[]) => {
    setPosts(change);
    setMemoryPosts(change);
    setTagPosts(change);
    setForYouPosts(change);
  };
  const replacePost = (post: Post) => updatePosts((list) => list.map((p) => (p.id === post.id ? post : p)));
  const changeCommentsCount = (postId: string, delta: number) =>
    updatePosts((list) => list.map((p) => (p.id === postId ? { ...p, commentsCount: Math.max(0, p.commentsCount + delta) } : p)));

  /** Thêm tin nhắn mới hoặc thay tin nhắn cũ (cùng id) trong một hội thoại. */
  const upsertMessage = (conversationId: string, message: Message) =>
    setMessages((prev) => {
      const list = prev[conversationId] || [];
      const exists = list.some((m) => m.id === message.id);
      return { ...prev, [conversationId]: exists ? list.map((m) => (m.id === message.id ? message : m)) : [...list, message] };
    });

  /** Sau khi gửi tin: cập nhật tin nhắn cuối để hội thoại hiện đúng trong danh sách. */
  const setLastMessage = (conversationId: string, message: Message) =>
    setConversations((list) => list.map((c) => (c.id === conversationId ? { ...c, lastMessage: message, updatedAt: message.createdAt } : c)));

  return {
    posts, setPosts, postsStatus, setPostsStatus, hasMorePosts, setHasMorePosts, isLoadingMorePosts, setIsLoadingMorePosts,
    memoryPosts, setMemoryPosts, tagPosts, setTagPosts, forYouPosts, setForYouPosts, forYouStatus, setForYouStatus, hasMoreForYou, setHasMoreForYou,
    comments, setComments, stories, setStories,
    friends, setFriends, friendsStatus, setFriendsStatus, friendRequests, setFriendRequests, sentFriendRequests, setSentFriendRequests, following, setFollowing,
    conversations, setConversations, messages, setMessages, typing, setTyping, typingTimers, conversationsRef,
    notifications, setNotifications, notificationsStatus, setNotificationsStatus, hasMoreNotifications, setHasMoreNotifications, toast, setToast,
    showToast, attempt, updatePosts, replacePost, changeCommentsCount, upsertMessage, setLastMessage,
  };
}

export type SocialStore = ReturnType<typeof useSocialStore>;
