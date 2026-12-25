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
  // pending = đã xin vào, đang chờ duyệt; invited = được bạn bè mời, chưa trả lời; banned = bị quản trị viên cấm
  myStatus: 'active' | 'pending' | 'invited' | 'banned' | null;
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
  status: 'active' | 'pending' | 'invited' | 'banned';
  invitedBy?: User; // người mời (khi status = invited)
  answers?: { question: string; answer: string }[]; // câu trả lời xin vào nhóm (chỉ quản trị viên thấy)
  joinedAt: string;
}

/** Một lời mời vào nhóm mình chưa trả lời. */
export interface GroupInvite {
  group: Group;
  invitedBy?: User;
  invitedAt: string;
}

/** Số liệu của một ngày trong biểu đồ thống kê nhóm. */
export interface DayCount {
  day: string; // dạng 2026-12-26
  count: number;
}

/** Thống kê nhóm (chỉ quản trị viên xem). */
export interface GroupStats {
  days: number;
  totals: { members: number; newMembers: number; posts: number; comments: number };
  newMembersByDay: DayCount[];
  postsByDay: DayCount[];
  commentsByDay: DayCount[];
  topContributors: { user: User; posts: number }[];
}

export interface GroupReport {
  id: string;
  reporter: User;
  reason: string;
  createdAt: string;
  post: Post;
}

/** Sự kiện của một nhóm (groupId) hoặc một trang (pageId). */
export interface GroupEvent {
  id: string;
  groupId?: string;
  pageId?: string;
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
