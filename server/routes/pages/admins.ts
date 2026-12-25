import { Router } from 'express';
import { PageModel, PAGE_POPULATE } from '../../models/Page';
import { UserModel } from '../../models/User';
import { validate, pageAdminSchema } from '../../validation';
import { pageToJson, getId } from '../../format';
import { isBlockedBetween } from '../../rules/privacyRules';
import { pageRoleOf } from '../../rules/pageRules';
import { notifyAboutPage, requirePageOwner, syncPageInbox, withPage } from './helpers';

// Chủ trang giao / đổi / gỡ vai trò quản lý trang: quản trị viên, biên tập viên, kiểm duyệt viên.
// Người được giao vai trò cũng tự rời được. Đội quản lý đổi thì hộp thư của trang đổi theo (syncPageInbox).

export const pageAdminsRouter = Router();

const ROLE_FIELD = { admin: 'admins', editor: 'editors', moderator: 'moderators' } as const;
const ROLE_NAME = { owner: 'chủ trang', admin: 'quản trị viên', editor: 'biên tập viên', moderator: 'kiểm duyệt viên' } as const;

/** Gỡ người này khỏi mọi vai trò của trang. */
const pullFromAllRoles = (userId: string) => ({ $pull: { admins: userId, editors: userId, moderators: userId } });

/** Tải lại trang sau khi đổi đội quản lý, cập nhật hộp thư rồi trả JSON. */
async function freshPage(pageId: unknown, me: string, following: boolean) {
  const updated = await PageModel.findById(pageId).populate(PAGE_POPULATE);
  await syncPageInbox(updated);
  return pageToJson(updated, me, following);
}

/** Giao vai trò (chỉ chủ trang). Người đã có vai trò khác thì được chuyển sang vai trò mới. */
pageAdminsRouter.post('/:id/admins', withPage, requirePageOwner, validate(pageAdminSchema), async (req, res) => {
  const { page, following } = res.locals;
  const me = req.userId;
  const { userId, role } = req.body as { userId: string; role: keyof typeof ROLE_FIELD };
  if (userId === me) return res.status(400).json({ error: 'Bạn đã là chủ trang.' });
  if (!(await UserModel.exists({ _id: userId }))) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
  if (await isBlockedBetween(me, userId)) return res.status(403).json({ error: 'Không thể giao vai trò cho người dùng này.' });
  const currentRole = pageRoleOf(page, userId);
  if (currentRole === role) return res.status(409).json({ error: `Người này đã là ${ROLE_NAME[role]} của trang.` });

  if (currentRole) await PageModel.updateOne({ _id: page._id }, pullFromAllRoles(userId));
  await PageModel.updateOne({ _id: page._id }, { $addToSet: { [ROLE_FIELD[role]]: userId } });
  await notifyAboutPage(page, userId, me, `đã giao cho bạn vai trò ${ROLE_NAME[role]} của trang "${page.name}".`);
  res.json({ page: await freshPage(page._id, me, following) });
});

/** Gỡ vai trò: chủ trang gỡ được bất kỳ ai; người có vai trò tự rời được. Không ai gỡ được chủ trang. */
pageAdminsRouter.delete('/:id/admins/:userId', withPage, async (req, res) => {
  const { page, following } = res.locals;
  const me = req.userId;
  const targetId = req.params.userId;
  const ownerId = getId(page.owner);
  if (targetId === ownerId) return res.status(400).json({ error: 'Không thể gỡ chủ trang.' });
  if (me !== ownerId && me !== targetId) return res.status(403).json({ error: 'Chỉ chủ trang mới gỡ được vai trò của người khác.' });
  const role = pageRoleOf(page, targetId);
  if (!role) return res.status(404).json({ error: 'Người này không có vai trò nào trong trang.' });

  await PageModel.updateOne({ _id: page._id }, pullFromAllRoles(targetId));
  if (targetId !== me) await notifyAboutPage(page, targetId, me, `đã gỡ vai trò ${ROLE_NAME[role]} của bạn khỏi trang "${page.name}".`);
  res.json({ page: await freshPage(page._id, me, following) });
});
