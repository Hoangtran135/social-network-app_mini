import type { User } from './user';
import type { Post } from './post';

// Nhóm giao lưu: nhóm, thành viên, báo cáo bài viết, sự kiện.

export type GroupRole = 'owner' | 'admin' | 'member';

export interface Group {
  id: string;
  name: string;
  description: string;
  rules: string[];
  privacy: 'public' | 'private';
  avatar?: string;
  cover?: string;
  ownerId: string;
  postApproval: boolean; // bài của thành viên thường phải được duyệt
  joinQuestions: string[]; // câu hỏi khi xin vào nhóm riêng tư
  membersCount: number;
  createdAt: string;
  myRole: GroupRole | null; // vai trò của mình (null nếu chưa là thành viên)
  myStatus: 'active' | 'pending' | null; // pending = đã xin vào, đang chờ duyệt
  // Chỉ có khi mình là quản trị viên: số việc đang chờ xử lý
  pendingMembersCount?: number;
  pendingPostsCount?: number;
  openReportsCount?: number;
  topics?: string[]; // chủ đề của nhóm
  reasons?: string[]; // chỉ có ở danh sách gợi ý: vì sao gợi ý
}

export interface GroupMember {
  user: User;
  role: GroupRole;
  status: 'active' | 'pending';
  answers?: { question: string; answer: string }[]; // câu trả lời xin vào nhóm (chỉ quản trị viên thấy)
  joinedAt: string;
}

export interface GroupReport {
  id: string;
  reporter: User;
  reason: string;
  createdAt: string;
  post: Post;
}

export interface GroupEvent {
  id: string;
  groupId: string;
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt?: string;
  creator?: User;
  goingCount: number;
  interestedCount: number;
  myStatus: 'going' | 'interested' | null;
  ended: boolean;
}
