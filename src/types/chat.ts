import type { User } from './user';

// Cuộc trò chuyện và tin nhắn.

export interface MessageAttachment {
  type: 'image' | 'file' | 'audio'; // file = video hoặc tệp khác; audio = tin nhắn thoại
  url: string;
  name: string;
  size?: string;
}

/** Bản rút gọn của một tin để trích dẫn: tin đang được trả lời, tin đang ghim. */
export interface MessageQuote {
  id: string;
  senderId: string;
  senderName?: string;
  content: string;
  hasAttachment: boolean;
  isRecalled: boolean;
}

export interface Message {
  id: string;
  conversationId: string;
  kind?: 'text' | 'system';
  senderId: string;
  senderName: string;
  senderAvatar: string;
  content: string;
  attachments?: MessageAttachment[];
  sharedPostId?: string;
  replyTo?: MessageQuote; // tin này trả lời tin nào
  editedAt?: string; // có giá trị = tin đã được sửa
  createdAt: string;
  isRead: boolean; // mọi thành viên khác đã đọc
  deliveredTo?: string[]; // những người đã NHẬN tin (thiết bị đã báo về)
  isRecalled?: boolean;
  reactions?: Record<string, string>; // { userId: emoji }
}

export interface Conversation {
  id: string;
  isGroup: boolean;
  name?: string;
  avatar?: string;
  participants: User[];
  nicknames?: Record<string, string>; // { userId: biệt danh }
  themeColor?: string; // màu chủ đề chung của cuộc trò chuyện
  createdById?: string; // người tạo nhóm chat: được xoá thành viên
  pinnedMessage?: MessageQuote;
  mutedBy?: string[]; // những người đã tắt thông báo cuộc trò chuyện này
  groupId?: string; // chat chung của một nhóm
  page?: { id: string; name: string; avatar?: string }; // tin nhắn với một trang
  customerId?: string; // tin nhắn với trang: người nhắn cho trang
  lastMessage?: Message;
  unreadCount: number;
  updatedAt: string;
}
