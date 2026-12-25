import { RequestHandler } from 'express';
import { PageModel, PAGE_POPULATE } from '../../models/Page';
import { PageFollowModel } from '../../models/PageFollow';
import { ConversationModel } from '../../models/Conversation';
import { createNotification } from '../../services/createNotification';
import { emitToUsers } from '../../socketServer';
import { getId, Doc } from '../../format';
import { isAdminOf, isEditorOf, pageRoleOf, pageTeamIds } from '../../rules/pageRules';

// Phần dùng chung của các route Trang.
//
// "Middleware" là hàm chạy TRƯỚC hàm xử lý chính của route. Vd router.patch('/:id', withPage, requirePageAdmin, handler)
// sẽ chạy lần lượt: tìm trang → kiểm tra quyền → mới tới handler. Gọi next() để đi tiếp, trả về lỗi thì dừng lại ở đó.
// Dữ liệu chuyền từ middleware sang handler được cất trong res.locals.
//
// Vai trò trong trang và quyền của từng vai trò: xem server/rules/pageRules.ts.

/** Middleware: tìm trang theo :id (kèm đội quản lý) và xem người gọi có đang theo dõi không. */
export const withPage: RequestHandler = async (req, res, next) => {
  const page = await PageModel.findById(req.params.id).populate(PAGE_POPULATE);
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

/** Middleware (sau withPage): chủ trang, quản trị viên và biên tập viên được đi tiếp. */
export const requirePageEditor: RequestHandler = (req, res, next) => {
  if (!isEditorOf(res.locals.page, req.userId)) {
    res.status(403).json({ error: 'Chỉ quản trị viên hoặc biên tập viên của trang mới có quyền này.' });
    return;
  }
  next();
};

/** Middleware (sau withPage): bất kỳ ai trong đội quản lý trang được đi tiếp. */
export const requirePageTeam: RequestHandler = (req, res, next) => {
  if (!pageRoleOf(res.locals.page, req.userId)) {
    res.status(403).json({ error: 'Chỉ người quản lý trang mới có quyền này.' });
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

/** Báo cho đội quản lý trang (trừ người gây ra) rằng trang có thay đổi (số người theo dõi, đánh giá mới...) để màn hình của họ tự cập nhật. */
export function emitToPageAdmins(page: Doc, actorId: string) {
  const receivers = pageTeamIds(page).filter((id) => id !== actorId);
  emitToUsers(receivers, 'page:changed', { pageId: page.id });
}

/** Gửi thông báo về trang; bấm vào thì mở trang đó. */
export function notifyAboutPage(page: Doc, userId: string, actorId: string, content: string) {
  return createNotification({ user: userId, actor: actorId, type: 'system', content, targetId: page.id, targetType: 'page' });
}

/**
 * Đội quản lý trang thay đổi → cập nhật thành viên của mọi cuộc trò chuyện với trang:
 * mỗi cuộc gồm người nhắn tới (customer) + cả đội quản lý hiện tại.
 */
export async function syncPageInbox(page: Doc) {
  const team = pageTeamIds(page);
  const conversations = await ConversationModel.find({ page: page._id }).select('customer');
  await Promise.all(
    conversations.map((conversation: Doc) => {
      const participants = [...new Set([getId(conversation.customer), ...team])];
      return ConversationModel.updateOne({ _id: conversation._id }, { participants });
    })
  );
}
