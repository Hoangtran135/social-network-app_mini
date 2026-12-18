import { RequestHandler } from 'express';
import { PageModel } from '../../models/Page';
import { PageFollowModel } from '../../models/PageFollow';
import { createNotification } from '../../services/createNotification';
import { emitToUsers } from '../../socketServer';
import { getId, Doc } from '../../format';

// Phần dùng chung của các route Trang.
//
// "Middleware" là hàm chạy TRƯỚC hàm xử lý chính của route. Vd router.patch('/:id', withPage, requirePageAdmin, handler)
// sẽ chạy lần lượt: tìm trang → kiểm tra quyền → mới tới handler. Gọi next() để đi tiếp, trả về lỗi thì dừng lại ở đó.
// Dữ liệu chuyền từ middleware sang handler được cất trong res.locals.

/** Người này là chủ trang hoặc quản trị viên. */
export function isAdminOf(page: Doc, userId: string) {
  return getId(page.owner) === userId || page.admins.some((admin: Doc) => getId(admin) === userId);
}

/** Middleware: tìm trang theo :id (kèm chủ trang + quản trị viên) và xem người gọi có đang theo dõi không. */
export const withPage: RequestHandler = async (req, res, next) => {
  const page = await PageModel.findById(req.params.id).populate(['owner', 'admins']);
  if (!page) return res.status(404).json({ error: 'Không tìm thấy trang.' });
  const follow = await PageFollowModel.exists({ page: page._id, user: req.userId });
  res.locals.page = page;
  res.locals.following = !!follow;
  next();
};

/** Middleware (sau withPage): chỉ chủ trang và quản trị viên được đi tiếp. */
export const requirePageAdmin: RequestHandler = (req, res, next) => {
  if (!isAdminOf(res.locals.page, req.userId)) {
    res.status(403).json({ error: 'Chỉ quản trị viên của trang mới có quyền này.' });
    return;
  }
  next();
};

/** Middleware (sau withPage): chỉ chủ trang được đi tiếp. */
export const requirePageOwner: RequestHandler = (req, res, next) => {
  if (getId(res.locals.page.owner) !== req.userId) {
    res.status(403).json({ error: 'Chỉ chủ trang mới có quyền này.' });
    return;
  }
  next();
};

/** Báo cho chủ trang + quản trị viên (trừ người gây ra) rằng trang có thay đổi (số người theo dõi, đánh giá mới...) để màn hình của họ tự cập nhật. */
export function emitToPageAdmins(page: Doc, actorId: string) {
  const adminIds = [getId(page.owner), ...page.admins.map(getId)];
  const receivers = adminIds.filter((id) => id !== actorId);
  emitToUsers(receivers, 'page:changed', { pageId: page.id });
}

/** Gửi thông báo về trang; bấm vào thì mở trang đó. */
export function notifyAboutPage(page: Doc, userId: string, actorId: string, content: string) {
  return createNotification({ user: userId, actor: actorId, type: 'system', content, targetId: page.id, targetType: 'page' });
}
