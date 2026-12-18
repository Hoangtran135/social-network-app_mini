import type { User } from './user';

// Trang (fanpage): trang, đánh giá, thống kê.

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
  myRole: 'owner' | 'admin' | null; // vai trò của mình (null = người xem thường)
  isFollowing: boolean;
  admins?: User[]; // chỉ có khi mình là quản trị viên: chủ trang + các quản trị viên
  topics?: string[]; // chủ đề của trang
  phone?: string;
  email?: string;
  hours?: string;
  cta?: { label: 'contact' | 'shop' | 'book' | 'learn' | 'call' | 'sign_up'; url: string }; // nút kêu gọi hành động
  ratingAvg?: number; // điểm đánh giá trung bình 0–5
  ratingCount?: number;
  reasons?: string[]; // chỉ có ở danh sách gợi ý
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
  newFollowers: number;
  totals: { followers: number; posts: number; reactions: number; comments: number; shares: number };
  topPosts: { id: string; content: string; reactions: number; comments: number; shares: number; createdAt: string }[];
  rating: { avg: number; count: number };
}
