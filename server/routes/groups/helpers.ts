import { RequestHandler } from 'express';
import { GroupModel } from '../../models/Group';
import { GroupMemberModel } from '../../models/GroupMember';
import { GroupReportModel } from '../../models/GroupReport';
import { CommentModel } from '../../models/Comment';
import { ConversationModel } from '../../models/Conversation';
import { createNotification } from '../../services/createNotification';
import { isGroupAdmin, isActiveMember, getMemberIds } from '../../rules/groupRules';
import { Doc } from '../../format';

// Phần dùng chung của các route nhóm. Vai trò trong nhóm: owner (chủ nhóm) > admin (quản trị viên) > member (thành viên).
//
// "Middleware" là hàm chạy TRƯỚC hàm xử lý chính của route. Vd groupCoreRouter.delete('/:id', withGroup, requireOwner, handler)
// chạy lần lượt: tìm nhóm → kiểm tra vai trò → mới tới handler. Gọi next() để đi tiếp, trả về lỗi thì dừng lại ở đó.
// Dữ liệu chuyền từ middleware sang handler được cất trong res.locals.

/** Middleware: tìm nhóm theo :id và tư cách thành viên của người gọi (null nếu chưa tham gia). */
export const withGroup: RequestHandler = async (req, res, next) => {
  const group = await GroupModel.findById(req.params.id);
  if (!group) return res.status(404).json({ error: 'Không tìm thấy nhóm.' });
  res.locals.group = group;
  res.locals.membership = await GroupMemberModel.findOne({ group: group._id, user: req.userId });
  next();
};

/** Middleware (sau withGroup): chỉ thành viên đã được duyệt mới đi tiếp. */
export const requireActive: RequestHandler = (_req, res, next) => {
  if (!isActiveMember(res.locals.membership)) {
    res.status(403).json({ error: 'Bạn cần là thành viên của nhóm.' });
    return;
  }
  next();
};

/** Middleware (sau withGroup): chỉ chủ nhóm và quản trị viên mới đi tiếp. */
export const requireAdmin: RequestHandler = (_req, res, next) => {
  if (!isGroupAdmin(res.locals.membership)) {
    res.status(403).json({ error: 'Chỉ quản trị viên nhóm mới có quyền này.' });
    return;
  }
  next();
};

/** Middleware (sau withGroup): chỉ chủ nhóm mới đi tiếp. */
export const requireOwner: RequestHandler = (_req, res, next) => {
  if (res.locals.membership?.role !== 'owner') {
    res.status(403).json({ error: 'Chỉ chủ nhóm mới có quyền này.' });
    return;
  }
  next();
};

/** Mục ở tab Quản trị mà thông báo sẽ mở ra: yêu cầu tham gia, bài chờ duyệt, báo cáo. */
type AdminSection = 'join-requests' | 'pending-posts' | 'reports';

/** Gửi thông báo về nhóm cho một người; bấm vào thì mở trang nhóm. */
export function notifyGroup(userId: string, actor: string, group: Doc, content: string, focus?: AdminSection) {
  return createNotification({ user: userId, actor, type: 'system', content, targetId: group.id, targetType: 'group', focus });
}

/** Gửi thông báo cho chủ nhóm và mọi quản trị viên, trừ người gây ra sự việc. */
export async function notifyAdmins(group: Doc, actor: string, content: string, focus: AdminSection) {
  const adminIds = await getMemberIds(group.id, true);
  const receivers = adminIds.filter((id) => id !== actor);
  await Promise.all(receivers.map((id) => notifyGroup(id, actor, group, content, focus)));
}

/** Xoá một bài trong nhóm cùng bình luận và báo cáo của nó. */
export async function removePost(post: Doc) {
  await Promise.all([CommentModel.deleteMany({ post: post._id }), GroupReportModel.deleteMany({ post: post._id })]);
  await post.deleteOne();
}

/** Bỏ một người khỏi chat chung của nhóm (rời nhóm / bị đuổi / bị cấm). */
export async function removeFromGroupChat(groupId: string, userId: string) {
  await ConversationModel.updateOne({ group: groupId }, { $pull: { participants: userId, mutedBy: userId } });
}

/** Tăng / giảm số thành viên của nhóm. Dùng $inc để MongoDB tự cộng, nhiều người vào nhóm cùng lúc vẫn đếm đúng. */
export function changeMembersCount(groupId: string, by: 1 | -1) {
  return GroupModel.updateOne({ _id: groupId }, { $inc: { membersCount: by } });
}
