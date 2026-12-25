// Người dùng, lời mời kết bạn.

export type AvatarFrame = 'none' | 'blue' | 'green' | 'rose' | 'gold' | 'rainbow';
export type SocialPlatform = 'facebook' | 'github' | 'linkedin' | 'twitter' | 'instagram' | 'youtube' | 'tiktok';
export type RelationshipStatus = 'single' | 'dating' | 'engaged' | 'married' | 'complicated';
export type Gender = 'male' | 'female' | 'other';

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
  gender?: Gender; // giới tính chọn lúc đăng ký
  avatarFrame?: AvatarFrame; // khung quanh ảnh đại diện
  socialLinks?: Partial<Record<SocialPlatform, string>>; // chỉ gồm các liên kết có giá trị
  joinDate: string;
  friendsCount: number;
  isOnline?: boolean;
  lastActive?: string;
  blockedUserIds?: string[]; // chỉ có với chính mình
  role?: 'user' | 'admin'; // chỉ có với chính mình; 'admin' = quản trị hệ thống
  interests?: string[]; // chỉ có với chính mình: chủ đề quan tâm (id trong utils/topics.ts)
  purposes?: string[]; // chỉ có với chính mình: mục đích dùng mạng xã hội
  suggestionReasons?: string[]; // chỉ có ở danh sách gợi ý kết bạn: vì sao gợi ý ("3 bạn chung", "Cùng quan tâm: Làm đẹp")
}

export interface FriendRequest {
  id: string;
  sender: User;
  receiverId: string;
  receiver?: User;
  createdAt: string;
}
