// Kiểu dữ liệu dùng chung ở frontend. Phải khớp với JSON mà server trả về (xem server/formatResponse.ts).

export type ReactionType = 'like' | 'love' | 'haha' | 'wow' | 'sad' | 'angry';
export type Privacy = 'public' | 'friends' | 'only_me';
export type AvatarFrame = 'none' | 'blue' | 'green' | 'rose' | 'gold' | 'rainbow';
export type SocialPlatform = 'facebook' | 'github' | 'linkedin' | 'twitter' | 'instagram' | 'youtube' | 'tiktok';
export type RelationshipStatus = 'single' | 'dating' | 'engaged' | 'married' | 'complicated';

export interface User {
  id: string;
  name: string;
  username: string;
  email?: string; // chỉ có với chính mình (server không trả email của người khác)
  avatar: string;
  coverImage?: string;
  bio?: string;
  workplace?: string;
  education?: string;
  location?: string;
  website?: string;
  birthday?: string; // sinh nhật công khai dạng "MM-DD" (không có năm)
  birthDate?: string; // chỉ có với chính mình: ngày sinh đầy đủ "YYYY-MM-DD"
  relationship?: RelationshipStatus; // tình trạng mối quan hệ
  avatarFrame?: AvatarFrame; // khung quanh ảnh đại diện
  socialLinks?: Partial<Record<SocialPlatform, string>>; // chỉ gồm các liên kết có giá trị
  joinDate: string;
  friendsCount: number;
  isOnline?: boolean;
  lastActive?: string;
  blockedUserIds?: string[]; // chỉ có với chính mình
  emailVerified?: boolean; // chỉ có với chính mình; false = chưa bấm link xác minh trong email
  role?: 'user' | 'admin'; // chỉ có với chính mình; 'admin' = quản trị hệ thống
  interests?: string[]; // chỉ có với chính mình: chủ đề quan tâm (id trong utils/topics.ts)
  purposes?: string[]; // chỉ có với chính mình: mục đích dùng mạng xã hội
  suggestionReasons?: string[]; // chỉ có ở danh sách gợi ý kết bạn: vì sao gợi ý ("3 bạn chung", "Cùng quan tâm: Làm đẹp")
}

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

export interface FriendRequest {
  id: string;
  sender: User;
  receiverId: string;
  receiver?: User;
  createdAt: string;
}

export interface NotificationItem {
  id: string;
  userId: string;
  actor: User; // người gây ra thông báo
  type: 'like' | 'comment' | 'friend_request' | 'friend_accept' | 'system';
  content: string;
  targetId?: string;
  commentId?: string; // thông báo về bình luận: bình luận cần cuộn tới
  focus?: 'join-requests' | 'pending-posts' | 'reports'; // mục cần cuộn tới ở tab Quản trị của nhóm
  targetType?: 'post' | 'profile' | 'group' | 'page' | 'system';
  isRead: boolean;
  createdAt: string;
}

// ----- Nhóm giao lưu -----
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

// ----- Trang (fanpage) -----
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

// ----- Tìm kiếm tổng hợp -----
export interface SearchResults {
  query: string;
  people: { user: User; reasons: string[] }[];
  groups: { group: Group; reasons: string[] }[];
  pages: { page: Page; reasons: string[] }[];
  posts: { post: Post; reasons: string[] }[];
}

// ----- Quản trị hệ thống (/admin) -----
export interface AdminPerson {
  id: string;
  name: string;
  username: string;
  avatar?: string;
}

export interface AdminStats {
  users: number;
  online: number;
  banned: number;
  admins: number;
  newToday: number;
  posts: number;
  reels: number;
  comments: number;
  groups: number;
  pages: number;
  pendingReports: number;
}

export interface AdminUser extends AdminPerson {
  email: string;
  role: 'user' | 'admin';
  banned: boolean;
  banReason?: string;
  bannedAt?: string;
  isOnline: boolean;
  joinDate?: string;
}

export interface AdminPost {
  id: string;
  kind: 'post' | 'reel' | 'group' | 'page';
  content: string;
  mediaCount: number;
  author: AdminPerson | null;
  groupName?: string;
  pageName?: string;
  privacy: Privacy;
  groupStatus?: 'approved' | 'pending';
  commentsCount: number;
  reactionsCount: number;
  createdAt: string;
}

export interface AdminComment {
  id: string;
  content: string;
  author: AdminPerson | null;
  postId: string;
  postExcerpt: string;
  isReply: boolean;
  likesCount: number;
  createdAt: string;
}

export interface AdminGroup {
  id: string;
  name: string;
  description: string;
  privacy: 'public' | 'private';
  avatar?: string;
  owner: AdminPerson | null;
  membersCount: number;
  postsCount: number;
  createdAt: string;
}

export interface AdminPage {
  id: string;
  name: string;
  category: PageCategory;
  avatar?: string;
  owner: AdminPerson | null;
  followersCount: number;
  postsCount: number;
  createdAt: string;
}

export type ReportTarget = 'post' | 'comment' | 'user' | 'group' | 'page';
export type ReportReason = 'spam' | 'harassment' | 'hate' | 'violence' | 'nudity' | 'fake' | 'other';
export type ReportStatus = 'pending' | 'resolved' | 'dismissed';

export interface AdminReport {
  id: string;
  reporter: AdminPerson | null;
  targetType: ReportTarget;
  targetId: string;
  targetName: string;
  reason: ReportReason;
  description: string;
  status: ReportStatus;
  resolutionNote?: string;
  handledBy: AdminPerson | null;
  handledAt?: string;
  createdAt: string;
}

export interface Announcement {
  id: string;
  title: string;
  message: string;
  type: 'info' | 'warning' | 'alert';
  createdBy: AdminPerson | null;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  admin: AdminPerson | null;
  action: string;
  targetType: string;
  targetId?: string;
  details?: Record<string, unknown>;
  createdAt: string;
}

// ----- Thăm dò ý kiến, đánh giá trang, xu hướng -----
export interface Poll {
  options: { text: string; votes: number }[];
  multiple: boolean;
  endsAt?: string;
  totalVoters: number;
  myVotes: number[]; // chỉ số các lựa chọn mình đã chọn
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

export interface Trending {
  topics: { id: string; label: string; count: number }[];
  hashtags: { tag: string; count: number }[];
}

// ----- Sự kiện của nhóm, thống kê của trang -----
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

export interface PageInsights {
  followers: { date: string; count: number }[]; // 14 ngày gần nhất, cũ → mới
  newFollowers: number;
  totals: { followers: number; posts: number; reactions: number; comments: number; shares: number };
  topPosts: { id: string; content: string; reactions: number; comments: number; shares: number; createdAt: string }[];
  rating: { avg: number; count: number };
}
