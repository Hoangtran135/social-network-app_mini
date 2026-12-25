import { PostModel } from '../../models/Post';
import { postToJson, getId, Doc } from '../../format';
import { emitToAllowedViewers } from '../../rules/privacyRules';
import { canViewPost, emitToGroupMembers } from '../../rules/groupRules';

// Phần dùng chung của các route có trả về bài viết.

/**
 * Trong MongoDB, bài viết chỉ lưu ID của tác giả, người được gắn thẻ... `populate` là bước thay các id đó bằng thông tin đầy đủ.
 * Danh sách này dùng mỗi khi trả bài viết về trình duyệt.
 */
export const POPULATE = [
  { path: 'author' },
  { path: 'wallOwner' },
  { path: 'reactions.userId' },
  { path: 'savedBy' },
  { path: 'taggedUsers' },
  { path: 'group', select: 'name avatar' },
  { path: 'page', select: 'name avatar' },
];

export const POST_NOT_FOUND = 'Không tìm thấy bài viết.';
export const EMPTY_POST = 'Bài viết không được để trống.';
export const GROUP_POST_ERROR = 'Bài viết trong nhóm chỉ thao tác được trong trang nhóm.';

/** Bài không có gì cả: không chữ, không ảnh, không video, không thăm dò ý kiến. */
export function isEmptyPost(post: Doc) {
  return !post.content && !post.images?.length && !post.video && !post.poll;
}

/** Lấy bài viết theo id. Không tồn tại hoặc không được phép xem → null. */
export async function findPostIfVisible(id: string, userId: string) {
  const post = await PostModel.findById(id).populate(POPULATE);
  if (!post) return null;
  return (await canViewPost(post, userId)) ? post : null;
}

/**
 * Đẩy bài viết tới trình duyệt của những người đang online VÀ được xem bài đó, để họ thấy ngay mà không cần tải lại trang.
 * Bài trong nhóm: chỉ thành viên nhóm nhận; bài đang chờ duyệt: chỉ quản trị viên nhóm nhận.
 */
export function emitPostToViewers(post: Doc, event: 'post:new' | 'post:update') {
  const authorId = getId(post.author);
  const payload = { post: postToJson(post) };
  if (post.group) {
    const adminsOnly = post.groupStatus === 'pending';
    return emitToGroupMembers(getId(post.group), event, payload, { exclude: authorId, adminsOnly, hideFromBlockedBy: authorId });
  }
  return emitToAllowedViewers(post.privacy, authorId, event, payload);
}
