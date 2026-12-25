import type { User } from './user';

// Bài viết, bình luận, thăm dò ý kiến, story, xu hướng.

export type ReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry';
export type Privacy = 'public' | 'friends' | 'only_me';

/**
 * Nguồn của bài trên bảng tin trang chủ: own = bài của mình, friend = bạn bè, following = người mình theo dõi,
 * page = trang mình theo dõi, group = nhóm mình tham gia, interest = đúng chủ đề quan tâm, suggested = gợi ý chung.
 */
export type FeedSource = 'own' | 'friend' | 'following' | 'page' | 'group' | 'interest' | 'suggested';

export interface Post {
  id: string;
  author: User;
  wallOwnerId?: string; // có khi bài được đăng lên tường người khác
  wallOwnerName?: string;
  content: string;
  images?: string[];
  video?: string;
  topics?: string[]; // nhãn chủ đề của bài
  matchedTopics?: string[]; // chỉ có ở bảng tin trang chủ: chủ đề của bài trùng sở thích của mình
  exploration?: boolean; // chỉ có ở bảng tin trang chủ: bài khám phá (chủ đề ngoài sở thích)
  why?: string[]; // chỉ có ở bảng tin trang chủ: các lý do bài hiện ở đây (mục "Vì sao tôi thấy bài này?" trong menu ...)
  feedSource?: FeedSource; // chỉ có ở bảng tin trang chủ: bài đến từ đâu, mỗi loại hiện một kiểu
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
  groupAvatar?: string;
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
