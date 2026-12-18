import { Doc, getId, isoDate } from './common';

// Người dùng, lời mời kết bạn, thông báo → JSON.

/** Thông tin công khai của một người dùng (không có mật khẩu). */
export function userToJson(u: Doc) {
  if (!u) return null;
  return {
    id: getId(u), 
    name: u.name,
    username: u.username,
    // KHÔNG có email: thông tin riêng tư, chỉ trả cho chính chủ (xem meToJson)
    avatar: u.avatar,
    coverImage: u.coverImage,
    bio: u.bio,
    workplace: u.workplace,
    education: u.education,
    location: u.location,
    website: u.website,
    // Sinh nhật công khai chỉ gồm tháng-ngày "MM-DD" (cắt bỏ năm sinh "YYYY-") để giữ riêng tư tuổi
    birthday: u.birthDate ? u.birthDate.slice(5) : undefined,
    relationship: u.relationship || undefined,
    avatarFrame: u.avatarFrame || 'none',
    // Chỉ trả các liên kết có giá trị
    socialLinks: Object.fromEntries(Object.entries(u.socialLinks?.toObject?.() ?? u.socialLinks ?? {}).filter(([, v]) => typeof v === 'string' && v)),
    joinDate: isoDate(u.joinDate),
    friendsCount: u.friendsCount ?? 0,
    isOnline: u.isOnline,
    lastActive: isoDate(u.lastActive),
  };
}

/** Thông tin của chính mình: như trên + các thông tin riêng tư (email, người đã chặn, sở thích, ngày sinh đầy đủ). */
export function meToJson(u: Doc) {
  const base = userToJson(u);
  if (!base) return null;
  return {
    ...base,
    email: u.email,
    role: u.role === 'admin' ? 'admin' : 'user',
    blockedUserIds: (u.blockedUsers || []).map(getId),
    interests: u.interests || [],
    purposes: u.purposes || [],
    birthDate: u.birthDate || undefined, // "YYYY-MM-DD" đầy đủ, để chính chủ sửa
    emailVerified: u.emailVerified !== false,
  };
}

export function friendRequestToJson(r: Doc) {
  return {
    id: getId(r),
    sender: userToJson(r.sender),
    receiverId: getId(r.receiver),
    receiver: r.receiver?.name ? userToJson(r.receiver) : undefined,
    createdAt: r.createdAt,
  };
}

export function notificationToJson(n: Doc) {
  return {
    id: getId(n),
    userId: getId(n.user),
    actor: userToJson(n.actor),
    type: n.type,
    content: n.content,
    targetId: n.targetId,
    targetType: n.targetType,
    commentId: n.commentId,
    focus: n.focus,
    isRead: n.isRead,
    createdAt: n.createdAt,
  };
}
