import { PageModel } from '../models/Page';
import { getMembership, isGroupAdmin } from './groupRules';
import { pageRoleOf } from './pageRules';
import { Doc, getId } from '../format';

// NGƯỜI QUẢN LÝ MỘT BÀI VIẾT — được xoá bình luận của người khác và ghim bình luận trong bài:
//   • tác giả bài
//   • bài bạn bè đăng lên tường mình → chủ tường
//   • bài trong nhóm → quản trị viên / chủ nhóm
//   • bài của trang (fanpage) → bất kỳ ai trong đội quản lý trang (kể cả biên tập viên, kiểm duyệt viên)
// Giao diện dùng đúng quy tắc này để hiện nút "Xoá" / "Ghim" ở bình luận (PostCard tính `canManage` rồi truyền cho CommentSection).

export async function canManagePost(post: Doc, userId: string): Promise<boolean> {
  if (getId(post.author) === userId) return true;
  if (post.wallOwner && getId(post.wallOwner) === userId) return true;

  if (post.group) {
    const membership = await getMembership(getId(post.group), userId);
    return isGroupAdmin(membership);
  }

  if (post.page) {
    const page = await PageModel.findById(getId(post.page)).select('owner admins editors moderators').lean();
    if (!page) return false;
    return pageRoleOf(page, userId) !== null;
  }

  return false;
}
