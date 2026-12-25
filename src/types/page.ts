import type { User } from './user';

// Trang (fanpage): trang, đánh giá, thống kê.

/** Vai trò quản lý trang: chủ trang → quản trị viên → biên tập viên → kiểm duyệt viên. */
export type PageRole = 'owner' | 'admin' | 'editor' | 'moderator';

export type PageCategory = 'brand' | 'business' | 'community' | 'public_figure' | 'entertainment' | 'education' | 'nonprofit' | 'other';

export interface Page {
  id: string;
  name: string;
  category: PageCategory;
  description: string;
  website?: string;
  address?: string;
  avatar?: string;
  cover?: string;
  ownerId: string;
  followersCount: number;
  createdAt: string;
  myRole: PageRole | null; // vai trò của mình (null = người xem thường)
  isFollowing: boolean;
  admins?: User[]; // chỉ có khi mình là quản trị viên: chủ trang + các quản trị viên
  team?: { user: User; role: PageRole }[]; // chỉ có khi mình ở trong đội quản lý: cả đội kèm vai trò
  topics?: string[]; // chủ đề của trang
  phone?: string;
  email?: string;
  hours?: string;
  cta?: { label: 'contact' | 'shop' | 'book' | 'learn' | 'call' | 'sign_up'; url: string }; // nút kêu gọi hành động
  ratingAvg?: number; // điểm đánh giá trung bình 0–5
  ratingCount?: number;
  reasons?: string[]; // chỉ có ở danh sách gợi ý
}

/** Một bài hẹn giờ của trang (chưa đăng). */
export interface ScheduledPost {
  id: string;
  content: string;
  images: string[];
  video?: string;
  hasPoll: boolean;
  publishAt: string;
  author?: User;
  createdAt: string;
}

export interface PageReview {
  id: string;
  user: User;
  rating: number;
  text: string;
  createdAt: string;
  updatedAt: string;
  mine: boolean;
}

export interface ReviewSummary {
  avg: number;
  count: number;
  histogram: number[]; // số lượt đánh giá 1..5 sao
}

export interface PageInsights {
  followers: { date: string; count: number }[]; // 14 ngày gần nhất, cũ → mới
  comments: { date: string; count: number }[]; // bình luận mới trên bài của trang, cùng 14 ngày
  newFollowers: number;
  totals: { followers: number; posts: number; reactions: number; comments: number; shares: number };
  topPosts: { id: string; content: string; reactions: number; comments: number; shares: number; createdAt: string }[];
  rating: { avg: number; count: number };
}
