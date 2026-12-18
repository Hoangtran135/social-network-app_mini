import { Router } from 'express';
import { PageModel } from '../../models/Page';
import { PageFollowModel } from '../../models/PageFollow';
import { pageToJson, userToJson, getId, Doc } from '../../format';
import { isBlockedBetween } from '../../rules/privacyRules';
import { pageParams } from '../../utils/pagination';
import { decreaseCounter } from '../../utils/atomicUpdates';
import { emitToPageAdmins, notifyAboutPage, requirePageAdmin, withPage } from './helpers';

// Theo dõi / bỏ theo dõi trang, danh sách người theo dõi.

export const pageFollowRouter = Router();

const DUPLICATE_KEY = 11000; // mã lỗi của MongoDB khi tạo trùng bản ghi "chỉ được có một"

/** Tạo lượt theo dõi. Trả về true nếu vừa theo dõi lần đầu, false nếu đã theo dõi từ trước. */
async function createFollow(pageId: unknown, userId: string) {
  const follow = { page: pageId, user: userId };
  try {
    // upsert: chưa có thì tạo, có rồi thì thôi
    const result = await PageFollowModel.updateOne(follow, { $setOnInsert: follow }, { upsert: true });
    return result.upsertedCount === 1;
  } catch (error) {
    // Bấm 2 lần cùng lúc: request kia đã tạo trước rồi → không phải lỗi
    if ((error as { code?: number }).code === DUPLICATE_KEY) return false;
    throw error;
  }
}

/** Theo dõi trang. Bấm nhiều lần vẫn chỉ tính một. Người có quan hệ chặn với chủ trang không theo dõi được. */
pageFollowRouter.post('/:id/follow', withPage, async (req, res) => {
  const { page } = res.locals;
  const me = req.userId;
  const ownerId = getId(page.owner);
  if (await isBlockedBetween(me, ownerId)) return res.status(403).json({ error: 'Không thể theo dõi trang này.' });

  const isNewFollow = await createFollow(page._id, me);
  if (isNewFollow) {
    await PageModel.updateOne({ _id: page._id }, { $inc: { followersCount: 1 } });
    page.followersCount = (page.followersCount || 0) + 1;
    emitToPageAdmins(page, me); // quản trị viên đang mở trang thấy số người theo dõi nhảy ngay
    if (ownerId !== me) await notifyAboutPage(page, ownerId, me, `đã theo dõi trang "${page.name}" của bạn.`);
  }
  res.json({ page: pageToJson(page, me, true) });
});

/** Bỏ theo dõi trang. */
pageFollowRouter.delete('/:id/follow', withPage, async (req, res) => {
  const { page } = res.locals;
  const { deletedCount } = await PageFollowModel.deleteOne({ page: page._id, user: req.userId });
  if (deletedCount === 1) {
    await PageModel.updateOne({ _id: page._id }, decreaseCounter('followersCount', 1), { updatePipeline: true });
    page.followersCount = Math.max(0, page.followersCount - 1);
    emitToPageAdmins(page, req.userId);
  }
  res.json({ page: pageToJson(page, req.userId, false) });
});

/** Danh sách người theo dõi (chỉ quản trị viên của trang), mới nhất trước. */
pageFollowRouter.get('/:id/followers', withPage, requirePageAdmin, async (req, res) => {
  const { limit, skip } = pageParams(req.query, 50);
  const filter = { page: res.locals.page._id };
  const [follows, total] = await Promise.all([
    PageFollowModel.find(filter).sort({ createdAt: -1, _id: -1 }).limit(limit).skip(skip).populate('user'),
    PageFollowModel.countDocuments(filter),
  ]);
  const users = follows.filter((follow: Doc) => follow.user).map((follow: Doc) => userToJson(follow.user));
  res.json({ users, hasMore: skip + limit < total });
});
