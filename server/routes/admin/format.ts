import { Doc, getId } from '../../format';

// Dạng dữ liệu trả cho trang quản trị. Khác dữ liệu công khai: có email, trạng thái khoá, vai trò...

function toIsoString(date?: Date) {
  return date ? new Date(date).toISOString() : undefined;
}

/** Cắt bớt đoạn chữ dài để hiện trong bảng. */
function excerpt(text: string | undefined, maxLength: number) {
  if (!text) return '';
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}

/** Người thực hiện / tác giả rút gọn. Tài khoản đã bị xoá → null. */
export function personToJson(user: Doc) {
  if (!user?.name) return null;
  return { id: getId(user), name: user.name, username: user.username, avatar: user.avatar };
}

export function adminUserToJson(user: Doc) {
  return {
    id: getId(user),
    name: user.name,
    username: user.username,
    email: user.email,
    avatar: user.avatar,
    role: user.role === 'admin' ? 'admin' : 'user',
    banned: !!user.banned,
    banReason: user.banReason,
    bannedAt: toIsoString(user.bannedAt),
    isOnline: !!user.isOnline,
    emailVerified: user.emailVerified !== false,
    joinDate: toIsoString(user.joinDate),
    lastActive: toIsoString(user.lastActive),
  };
}

/** Loại bài: reel / bài trong nhóm / bài của trang / bài thường. */
function postKind(post: Doc) {
  if (post.kind === 'reel') return 'reel';
  if (post.group) return 'group';
  if (post.page) return 'page';
  return 'post';
}

export function adminPostToJson(post: Doc) {
  return {
    id: getId(post),
    kind: postKind(post),
    content: excerpt(post.content, 300),
    mediaCount: post.images.length + (post.video ? 1 : 0),
    author: personToJson(post.author),
    groupName: post.group?.name,
    pageName: post.page?.name,
    privacy: post.privacy,
    groupStatus: post.group ? post.groupStatus : undefined,
    commentsCount: post.commentsCount,
    reactionsCount: post.reactions.length,
    createdAt: toIsoString(post.createdAt),
  };
}

export function adminCommentToJson(comment: Doc) {
  return {
    id: getId(comment),
    content: comment.content || (comment.image ? '[Ảnh]' : ''),
    author: personToJson(comment.author),
    postId: getId(comment.post),
    postExcerpt: excerpt(comment.post?.content, 80),
    isReply: !!comment.parent,
    likesCount: comment.likes.length,
    createdAt: toIsoString(comment.createdAt),
  };
}

export function adminGroupToJson(group: Doc, postsCount: number) {
  return {
    id: getId(group),
    name: group.name,
    description: excerpt(group.description, 200),
    privacy: group.privacy,
    avatar: group.avatar,
    owner: personToJson(group.owner),
    membersCount: group.membersCount,
    postsCount,
    createdAt: toIsoString(group.createdAt),
  };
}

export function adminPageToJson(page: Doc, postsCount: number) {
  return {
    id: getId(page),
    name: page.name,
    category: page.category,
    avatar: page.avatar,
    owner: personToJson(page.owner),
    followersCount: page.followersCount,
    postsCount,
    createdAt: toIsoString(page.createdAt),
  };
}

export function adminReportToJson(report: Doc) {
  return {
    id: getId(report),
    reporter: personToJson(report.reporter),
    targetType: report.targetType,
    targetId: report.targetId,
    targetName: report.targetName,
    reason: report.reason,
    description: report.description,
    status: report.status,
    resolutionNote: report.resolutionNote,
    handledBy: personToJson(report.handledBy),
    handledAt: toIsoString(report.handledAt),
    createdAt: toIsoString(report.createdAt),
  };
}

export function announcementToJson(announcement: Doc) {
  return {
    id: getId(announcement),
    title: announcement.title,
    message: announcement.message,
    type: announcement.type,
    createdBy: personToJson(announcement.createdBy),
    createdAt: toIsoString(announcement.createdAt),
  };
}

export function auditLogToJson(log: Doc) {
  return {
    id: getId(log),
    admin: personToJson(log.admin),
    action: log.action,
    targetType: log.targetType,
    targetId: log.targetId,
    details: log.details,
    createdAt: toIsoString(log.createdAt),
  };
}
