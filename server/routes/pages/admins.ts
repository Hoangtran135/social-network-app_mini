import { Router } from 'express';
import { PageModel } from '../../models/Page';
import { UserModel } from '../../models/User';
import { validate, pageAdminSchema } from '../../validation';
import { pageToJson, getId, Doc } from '../../format';
import { isBlockedBetween } from '../../rules/privacyRules';
import { isAdminOf, notifyAboutPage, requirePageOwner, withPage } from './helpers';

// Chủ trang thêm / gỡ quản trị viên.

export const pageAdminsRouter = Router();

/** Thêm quản trị viên (chỉ chủ trang). */
pageAdminsRouter.post('/:id/admins', withPage, requirePageOwner, validate(pageAdminSchema), async (req, res) => {
  const { page, following } = res.locals;
  const me = req.userId;
  const { userId } = req.body;
  if (userId === me) return res.status(400).json({ error: 'Bạn đã là chủ trang.' });
  if (!(await UserModel.exists({ _id: userId }))) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
  if (await isBlockedBetween(me, userId)) return res.status(403).json({ error: 'Không thể thêm người dùng này làm quản trị viên.' });
  if (isAdminOf(page, userId)) return res.status(409).json({ error: 'Người này đã là quản trị viên của trang.' });

  await PageModel.updateOne({ _id: page._id }, { $addToSet: { admins: userId } });
  await notifyAboutPage(page, userId, me, `đã thêm bạn làm quản trị viên của trang "${page.name}".`);
  const updated = await PageModel.findById(page._id).populate(['owner', 'admins']);
  res.json({ page: pageToJson(updated, me, following) });
});

/** Gỡ quản trị viên: chủ trang gỡ được bất kỳ ai; quản trị viên tự rời được. Không ai gỡ được chủ trang. */
pageAdminsRouter.delete('/:id/admins/:userId', withPage, async (req, res) => {
  const { page, following } = res.locals;
  const me = req.userId;
  const targetId = req.params.userId;
  const ownerId = getId(page.owner);
  if (targetId === ownerId) return res.status(400).json({ error: 'Không thể gỡ chủ trang.' });
  if (me !== ownerId && me !== targetId) return res.status(403).json({ error: 'Chỉ chủ trang mới gỡ được quản trị viên khác.' });
  const isPageAdmin = page.admins.some((admin: Doc) => getId(admin) === targetId);
  if (!isPageAdmin) return res.status(404).json({ error: 'Người này không phải quản trị viên của trang.' });

  await PageModel.updateOne({ _id: page._id }, { $pull: { admins: targetId } });
  if (targetId !== me) await notifyAboutPage(page, targetId, me, `đã gỡ quyền quản trị viên của bạn khỏi trang "${page.name}".`);
  const updated = await PageModel.findById(page._id).populate(['owner', 'admins']);
  res.json({ page: pageToJson(updated, me, following) });
});
