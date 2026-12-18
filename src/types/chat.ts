import type { User } from './user';

// Cuộc trò chuyện và tin nhắn.

export interface MessageAttachment {
  type: 'image' | 'file';
  url: string;
  name: string;
  size?: string;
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
  lastMessage?: Message;
  unreadCount: number;
  updatedAt: string;
}
