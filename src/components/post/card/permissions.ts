import { GroupRole, Post } from '../../../types';

/** Người xem được làm gì với một bài viết. */
export interface PostPermissions {
  isOwner: boolean; // người xem là tác giả
  isGroupPost: boolean;
  isGroupAdmin: boolean; // bài trong nhóm và người xem là quản trị viên / chủ nhóm
  isWallOwner: boolean; // bài bạn bè đăng lên trang cá nhân của người xem
  isPageAdmin: boolean; // bài của Trang và người xem là quản trị viên của Trang đó
  /** Được ghim / xoá bình luận của người khác (cùng quy tắc với server/rules/postManagers.ts). */
  canManage: boolean;
}

export function getPostPermissions(
  post: Post,
  viewerId: string | undefined,
  groupRole: GroupRole | null,
  pageAdmin: boolean
): PostPermissions {
  const isOwner = post.author.id === viewerId;
  const isGroupPost = !!post.groupId;
  const isGroupAdmin = isGroupPost && (groupRole === 'owner' || groupRole === 'admin');
  const isWallOwner = !!post.wallOwnerId && post.wallOwnerId === viewerId;
  const isPageAdmin = pageAdmin && !!post.pageId;
  const canManage = isOwner || isWallOwner || isGroupAdmin || isPageAdmin;
  return { isOwner, isGroupPost, isGroupAdmin, isWallOwner, isPageAdmin, canManage };
}
