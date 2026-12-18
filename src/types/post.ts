import type { User } from './user';

// Bài viết, bình luận, thăm dò ý kiến, story, xu hướng.

export type ReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry';
export type Privacy = 'public' | 'friends' | 'only_me';

export interface Post {
  id: string;
  author: User;
  wallOwnerId?: string; // có khi bài được đăng lên tường người khác
  wallOwnerName?: string;
  content: string;
  images?: string[];
  video?: string;
  topics?: string[]; // nhãn chủ đề của bài
  matchedTopics?: string[]; // chỉ có ở bảng tin "Dành cho bạn": chủ đề của bài trùng sở thích của mình
  exploration?: boolean; // chỉ có ở bảng tin "Dành cho bạn": bài khám phá (chủ đề ngoài sở thích)
  why?: string[]; // chỉ có ở bảng tin "Dành cho bạn": các lý do bài được gợi ý ("Vì sao tôi thấy bài này?")
  poll?: Poll; // bài có thăm dò ý kiến
  announcement?: boolean; // bài thông báo của quản trị viên nhóm (luôn đứng đầu)
  privacy: Privacy;
  feeling?: string;
  location?: string;
  taggedUsers?: User[];
  createdAt: string;
  updatedAt?: string; // lần sửa nội dung gần nhất
  reactions: { type: ReactionType; userId: string; userName: string }[];
  commentsCount: number;
  sharesCount: number;
  isSaved?: boolean; // người đang xem đã lưu bài này chưa
  pinned?: boolean;
  pinnedCommentId?: string; // bình luận gốc được chủ bài ghim lên đầu
  hashtags?: string[]; // chữ thường
  commentsDisabled?: boolean; // chủ bài đã tắt bình luận
  editHistory?: { content: string; editedAt: string }[]; // các phiên bản nội dung TRƯỚC mỗi lần sửa (editedAt = lúc bị thay thế)
  groupId?: string; // có khi là bài đăng trong nhóm (chỉ xem ở trang nhóm)
  groupName?: string;
  groupStatus?: 'approved' | 'pending'; // pending = đang chờ quản trị viên duyệt
  pageId?: string; // có khi bài được đăng với tư cách một Trang (fanpage)
  pageName?: string;
  pageAvatar?: string;
  kind?: 'reel'; // reel = video ngắn (chỉ hiện ở mục Reels)
  viewsCount?: number; // số lượt xem của reel
}

export interface Comment {
  id: string;
  postId: string;
  author: User;
  content: string;
  image?: string;
  taggedUsers?: User[];
  createdAt: string;
  likes: string[]; // id những người đã THÍCH (chỉ cảm xúc "like")
  reactions?: { type: ReactionType; userId: string }[]; // mọi cảm xúc, gồm cả like
  editedAt?: string; // lần sửa gần nhất
  parentId?: string; // có giá trị = đây là câu trả lời
}

export interface Poll {
  options: { text: string; votes: number }[];
  multiple: boolean;
  endsAt?: string;
  totalVoters: number;
  myVotes: number[]; // chỉ số các lựa chọn mình đã chọn
}

export interface Story {
  id: string;
  user: User;
  type: 'image' | 'text';
  privacy: 'public' | 'friends';
  mediaUrl?: string;
  textContent?: string;
  backgroundGradient?: string;
  createdAt: string;
  expiresAt: string;
  viewers: { userId: string; userName: string; avatar: string; viewedAt: string }[];
  reactions?: { userId: string; userName: string; avatar: string; emoji: string }[]; // cảm xúc nhanh (mỗi người một emoji)
}

export interface Trending {
  topics: { id: string; label: string; count: number }[];
  hashtags: { tag: string; count: number }[];
}
