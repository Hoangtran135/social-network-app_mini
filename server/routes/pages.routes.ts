import { Router, RequestHandler } from 'express';
import { PageModel } from '../models/Page';
import { PageReviewModel } from '../models/PageReview';
import { PageFollowModel } from '../models/PageFollow';
import { PostModel } from '../models/Post';
import { CommentModel } from '../models/Comment';
import { UserModel } from '../models/User';
import { createNotification } from '../createNotification';
import { requireAuth } from '../jwtAuth';
import { validate, createPageSchema, updatePageSchema, pageAdminSchema, createPagePostSchema, reviewSchema } from '../validation';
import { emitToUsers } from '../socketServer';
import { rankPages } from '../recommend';
import { buildPoll } from '../polls';
import { pageToJson, postToJson, userToJson, getId, Doc } from '../formatResponse';
import { emitToAllowedViewers, isBlockedBetween } from '../privacyRules';
import { pageParams } from '../pagination';
import { extractHashtags } from '../hashtags';
import { TOPIC_IDS, topicsFor } from '../topics';
import { POPULATE } from './posts.routes';
import { escapeRegex } from '../regex';
import { removePage } from '../contentRemoval';

// API Trang / fanpage (/api/pages): danh sách (của tôi / đang theo dõi / khám phá), tạo, xem, sửa, xoá trang,
// theo dõi / bỏ theo dõi, quản trị viên (chủ trang thêm / gỡ), đăng bài với tư cách trang và xoá bài của trang.
// Bài của trang luôn công khai (hiện ở bảng tin và trang của trang); chủ trang + quản trị viên là những người được đăng.

export const pagesRouter = Router();
pagesRouter.use(requireAuth);

const isAdminOf = (page: Doc, userId: string) => getId(page.owner) === userId || page.admins.some((a: Doc) => getId(a) === userId);

/** Nạp trang theo :id (kèm chủ trang + quản trị viên) và trạng thái theo dõi của người gọi vào res.locals. */
const withPage: RequestHandler = async (req, res, next) => {
  const page = await PageModel.findById(req.params.id).populate(['owner', 'admins']);
  if (!page) return res.status(404).json({ error: 'Không tìm thấy trang.' });
  res.locals.page = page;
  res.locals.following = !!(await PageFollowModel.exists({ page: page._id, user: req.userId }));
  next();
};
const requirePageAdmin: RequestHandler = (req, res, next) => (isAdminOf(res.locals.page, req.userId) ? next() : void res.status(403).json({ error: 'Chỉ quản trị viên của trang mới có quyền này.' }));
const requirePageOwner: RequestHandler = (req, res, next) => (getId(res.locals.page.owner) === req.userId ? next() : void res.status(403).json({ error: 'Chỉ chủ trang mới có quyền này.' }));

/** Xoá một bài của trang cùng bình luận của nó và báo cho mọi người xem. */
async function removePagePost(post: Doc, actorId: string) {
  await CommentModel.deleteMany({ post: post._id });
  await post.deleteOne();
  emitToAllowedViewers('public', actorId, 'post:delete', { postId: post.id }, actorId);
}

/** Trang gợi ý theo sở thích + bạn bè đang theo dõi (phải đặt trước '/:id'). */
pagesRouter.get('/suggested', async (req, res) => {
  const mine = await UserModel.findById(req.userId).select('interests');
  const ranked = await rankPages(req.userId, mine?.interests ?? [], Math.min(Number(req.query.limit) || 6, 20));
  res.json({ pages: ranked.map(({ item, reasons }) => ({ ...pageToJson(item, req.userId, false), reasons })) });
});

/** Báo cho chủ trang + quản trị viên (trừ người gây ra) rằng trang có thay đổi cần cập nhật (số người theo dõi, đánh giá mới...). */
const emitToPageAdmins = (page: Doc, actorId: string, event = 'page:changed') =>
  emitToUsers([getId(page.owner), ...page.admins.map(getId)].filter((id) => id !== actorId), event, { pageId: page.id });

/** Danh sách trang. scope: mine = trang mình quản trị; following = trang mình theo dõi; còn lại (discover) = trang chưa theo dõi / không quản trị. */
pagesRouter.get('/', async (req, res) => {
  const me = req.userId;
  const { limit, skip } = pageParams(req.query, 30);
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const filter: Record<string, unknown> = q ? { name: new RegExp(escapeRegex(q), 'i') } : {};
  if (typeof req.query.topic === 'string' && TOPIC_IDS.includes(req.query.topic)) filter.topics = req.query.topic; // lọc theo chủ đề
  const followed = (await PageFollowModel.find({ user: me }).select('page')).map((f: Doc) => f.page);
  const scope = req.query.scope;
  let sort: Record<string, 1 | -1> = { followersCount: -1, createdAt: -1 };
  if (scope === 'mine') {
    filter.$or = [{ owner: me }, { admins: me }];
    sort = { createdAt: -1 };
  } else if (scope === 'following') {
    filter._id = { $in: followed };
    sort = { followersCount: -1, createdAt: -1 };
  } else {
    filter._id = { $nin: followed };
    filter.owner = { $ne: me };
    filter.admins = { $ne: me };
  }
  const pages = await PageModel.find(filter).sort(sort).limit(limit).skip(skip).populate(['owner', 'admins']);
  const followedSet = new Set(followed.map(String));
  res.json({ pages: pages.map((p: Doc) => pageToJson(p, me, followedSet.has(getId(p)))) });
});

/** Tạo trang: người tạo là chủ trang. */
pagesRouter.post('/', validate(createPageSchema), async (req, res) => {
  const page = await PageModel.create({ ...req.body, cta: req.body.cta ?? undefined, topics: topicsFor(`${req.body.name} ${req.body.description}`, req.body.topics), owner: req.userId });
  await page.populate(['owner', 'admins']);
  res.json({ page: pageToJson(page, req.userId, false) });
});

pagesRouter.get('/:id', withPage, (req, res) => res.json({ page: pageToJson(res.locals.page, req.userId, res.locals.following) }));

/** Sửa trang (chủ trang + quản trị viên). */
pagesRouter.patch('/:id', withPage, requirePageAdmin, validate(updatePageSchema), async (req, res) => {
  const { page, following } = res.locals;
  const { cta, ...rest } = req.body;
  Object.assign(page, rest);
  if (cta !== undefined) page.cta = cta ?? undefined; // null = gỡ nút kêu gọi hành động
  if (req.body.name !== undefined || req.body.description !== undefined || req.body.topics !== undefined) page.topics = topicsFor(`${page.name} ${page.description}`, req.body.topics);
  await page.save();
  res.json({ page: pageToJson(page, req.userId, following) });
  emitToPageAdmins(page, req.userId);
});

/** Xoá trang (chủ trang): xoá cả bài viết, bình luận và lượt theo dõi. */
pagesRouter.delete('/:id', withPage, requirePageOwner, async (_req, res) => {
  const { page } = res.locals;
  await removePage(page);
  res.json({ ok: true });
});

// ----- Theo dõi -----

/** Theo dõi trang (không trùng: theo dõi nhiều lần / song song vẫn chỉ tính một). Chủ trang được báo. */
pagesRouter.post('/:id/follow', withPage, async (req, res) => {
  const { page } = res.locals;
  const me = req.userId;
  let inserted = false;
  try {
    inserted = (await PageFollowModel.updateOne({ page: page._id, user: me }, { $setOnInsert: { page: page._id, user: me } }, { upsert: true })).upsertedCount === 1;
  } catch (err) {
    if ((err as { code?: number }).code !== 11000) throw err; // 2 yêu cầu cùng lúc: bên kia đã tạo rồi
  }
  if (inserted) {
    await PageModel.updateOne({ _id: page._id }, { $inc: { followersCount: 1 } });
    page.followersCount = (page.followersCount || 0) + 1;
    emitToPageAdmins(page, me); // quản trị viên đang mở trang thấy số người theo dõi nhảy ngay
    if (getId(page.owner) !== me) await createNotification({ user: getId(page.owner), actor: me, type: 'system', content: `đã theo dõi trang "${page.name}" của bạn.`, targetId: page.id, targetType: 'page' });
  }
  res.json({ page: pageToJson(page, me, true) });
});

/** Bỏ theo dõi trang. */
pagesRouter.delete('/:id/follow', withPage, async (req, res) => {
  const { page } = res.locals;
  const removed = (await PageFollowModel.deleteOne({ page: page._id, user: req.userId })).deletedCount === 1;
  if (removed) {
    await PageModel.updateOne({ _id: page._id }, [{ $set: { followersCount: { $max: [0, { $subtract: [{ $ifNull: ['$followersCount', 0] }, 1] }] } } }], { updatePipeline: true });
    page.followersCount = Math.max(0, page.followersCount - 1);
    emitToPageAdmins(page, req.userId);
  }
  res.json({ page: pageToJson(page, req.userId, false) });
});

/** Danh sách người theo dõi (chỉ quản trị viên của trang). */
/**
 * Thống kê của trang (chỉ quản trị viên): người theo dõi mới theo từng ngày trong 14 ngày qua (đủ 14 mốc, ngày không có = 0), tổng tương tác của bài,
 * 3 bài nổi bật nhất (điểm = cảm xúc + 2×bình luận + 3×chia sẻ) và điểm đánh giá.
 */
pagesRouter.get('/:id/insights', withPage, requirePageAdmin, async (_req, res) => {
  const { page } = res.locals;
  const DAYS = 14;
  const VN = 7 * 3_600_000; // chia ngày theo giờ Việt Nam (UTC+7), không phụ thuộc múi giờ máy chủ
  const today = new Date(Date.now() + VN);
  today.setUTCHours(0, 0, 0, 0);
  const start = new Date(today.getTime() - (DAYS - 1) * 86_400_000 - VN); // 0h giờ VN của ngày đầu tiên
  const [perDay, posts] = await Promise.all([
    PageFollowModel.aggregate([{ $match: { page: page._id, createdAt: { $gte: start } } }, { $group: { _id: { $dateToString: { format: '%Y-%m-%d', date: '$createdAt', timezone: '+07:00' } }, count: { $sum: 1 } } }]),
    PostModel.find({ page: page._id }).select('content reactions commentsCount sharesCount viewsCount createdAt').lean(),
  ]);
  const byDay = new Map<string, number>(perDay.map((r: { _id: string; count: number }) => [r._id, r.count]));
  const followers = Array.from({ length: DAYS }, (_, i) => {
    const date = new Date(today.getTime() - (DAYS - 1 - i) * 86_400_000).toISOString().slice(0, 10);
    return { date, count: byDay.get(date) ?? 0 };
  });
  const score = (p: Doc) => p.reactions.length + 2 * p.commentsCount + 3 * p.sharesCount;
  res.json({
    followers,
    newFollowers: followers.reduce((sum, d) => sum + d.count, 0),
    totals: {
      followers: page.followersCount || 0,
      posts: posts.length,
      reactions: posts.reduce((sum: number, p: Doc) => sum + p.reactions.length, 0),
      comments: posts.reduce((sum: number, p: Doc) => sum + p.commentsCount, 0),
      shares: posts.reduce((sum: number, p: Doc) => sum + p.sharesCount, 0),
    },
    topPosts: [...posts].sort((a: Doc, b: Doc) => score(b) - score(a)).slice(0, 3).map((p: Doc) => ({ id: getId(p), content: (p.content || '').slice(0, 100), reactions: p.reactions.length, comments: p.commentsCount, shares: p.sharesCount, createdAt: p.createdAt })),
    rating: { avg: page.ratingAvg || 0, count: page.ratingCount || 0 },
  });
});

pagesRouter.get('/:id/followers', withPage, requirePageAdmin, async (req, res) => {
  const { limit, skip } = pageParams(req.query, 50);
  const follows = await PageFollowModel.find({ page: res.locals.page._id }).sort({ createdAt: -1 }).limit(limit).skip(skip).populate('user');
  res.json({ users: follows.filter((f: Doc) => f.user).map((f: Doc) => userToJson(f.user)) });
});

// ----- Quản trị viên -----

/** Thêm quản trị viên (chủ trang). */
pagesRouter.post('/:id/admins', withPage, requirePageOwner, validate(pageAdminSchema), async (req, res) => {
  const { page } = res.locals;
  const { userId } = req.body;
  if (userId === req.userId) return res.status(400).json({ error: 'Bạn đã là chủ trang.' });
  if (!(await UserModel.exists({ _id: userId }))) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
  if (await isBlockedBetween(req.userId, userId)) return res.status(403).json({ error: 'Không thể thêm người dùng này làm quản trị viên.' });
  if (isAdminOf(page, userId)) return res.status(409).json({ error: 'Người này đã là quản trị viên của trang.' });
  await PageModel.updateOne({ _id: page._id }, { $addToSet: { admins: userId } });
  await createNotification({ user: userId, actor: req.userId, type: 'system', content: `đã thêm bạn làm quản trị viên của trang "${page.name}".`, targetId: page.id, targetType: 'page' });
  const fresh = await PageModel.findById(page._id).populate(['owner', 'admins']);
  res.json({ page: pageToJson(fresh, req.userId, res.locals.following) });
});

/** Gỡ quản trị viên: chủ trang gỡ được bất kỳ ai; quản trị viên tự rời được. Chủ trang không bị gỡ. */
pagesRouter.delete('/:id/admins/:userId', withPage, async (req, res) => {
  const { page } = res.locals;
  const me = req.userId;
  const target = req.params.userId;
  if (getId(page.owner) === target) return res.status(400).json({ error: 'Không thể gỡ chủ trang.' });
  if (getId(page.owner) !== me && target !== me) return res.status(403).json({ error: 'Chỉ chủ trang mới gỡ được quản trị viên khác.' });
  if (!page.admins.some((a: Doc) => getId(a) === target)) return res.status(404).json({ error: 'Người này không phải quản trị viên của trang.' });
  await PageModel.updateOne({ _id: page._id }, { $pull: { admins: target } });
  if (target !== me) await createNotification({ user: target, actor: me, type: 'system', content: `đã gỡ quyền quản trị viên của bạn khỏi trang "${page.name}".`, targetId: page.id, targetType: 'page' });
  const fresh = await PageModel.findById(page._id).populate(['owner', 'admins']);
  res.json({ page: pageToJson(fresh, me, res.locals.following) });
});

// ----- Bài viết của trang -----

/** Bài viết của trang (công khai, mới nhất trước). */
pagesRouter.get('/:id/posts', withPage, async (req, res) => {
  const { limit, skip } = pageParams(req.query, 30);
  const posts = await PostModel.find({ page: res.locals.page._id }).sort({ pinned: -1, createdAt: -1 }).limit(limit).skip(skip).populate(POPULATE);
  res.json({ posts: posts.map((p: Doc) => postToJson(p, req.userId)) });
});

/** Đăng bài với tư cách trang (chủ trang + quản trị viên). */
pagesRouter.post('/:id/posts', withPage, requirePageAdmin, validate(createPagePostSchema), async (req, res) => {
  const { page } = res.locals;
  if (!req.body.content && !req.body.images?.length && !req.body.video && !req.body.poll) return res.status(400).json({ error: 'Bài viết không được để trống.' });
  const post = await PostModel.create({ ...req.body, author: req.userId, page: page._id, privacy: 'public', hashtags: extractHashtags(req.body.content), topics: topicsFor(req.body.content), poll: buildPoll(req.body.poll) });
  await post.populate(POPULATE);
  res.json({ post: postToJson(post, req.userId) });
  emitToAllowedViewers('public', req.userId, 'post:new', { post: postToJson(post) });
});

/** Ghim / bỏ ghim một bài của trang (tối đa 3 bài ghim): bài ghim luôn đứng đầu danh sách bài của trang. */
pagesRouter.post('/:id/posts/:postId/pin', withPage, requirePageAdmin, async (req, res) => {
  const post = await PostModel.findOne({ _id: req.params.postId, page: res.locals.page._id });
  if (!post) return res.status(404).json({ error: 'Không tìm thấy bài viết.' });
  if (!post.pinned && (await PostModel.countDocuments({ page: res.locals.page._id, pinned: true })) >= 3) return res.status(400).json({ error: 'Chỉ ghim được tối đa 3 bài trên trang.' });
  post.pinned = !post.pinned;
  await post.save();
  await post.populate(POPULATE);
  res.json({ post: postToJson(post, req.userId) });
  emitToAllowedViewers('public', req.userId, 'post:update', { post: postToJson(post) });
});

// ----- Đánh giá trang -----

/** Cập nhật điểm trung bình + số lượt đánh giá lưu sẵn trên trang (tính lại từ toàn bộ đánh giá). */
async function refreshRating(pageId: unknown) {
  const [row] = await PageReviewModel.aggregate([{ $match: { page: pageId } }, { $group: { _id: null, avg: { $avg: '$rating' }, count: { $sum: 1 } } }]);
  const summary = { ratingAvg: row ? Math.round(row.avg * 10) / 10 : 0, ratingCount: row?.count ?? 0 };
  await PageModel.updateOne({ _id: pageId }, summary);
  return summary;
}

const reviewToJson = (r: Doc, viewerId: string) => ({ id: getId(r), user: userToJson(r.user), rating: r.rating, text: r.text || '', createdAt: r.createdAt, updatedAt: r.updatedAt, mine: getId(r.user) === viewerId });

/** Đánh giá của trang: danh sách (mới nhất trước), đánh giá của mình và phân bố số sao. */
pagesRouter.get('/:id/reviews', withPage, async (req, res) => {
  const { limit, skip } = pageParams(req.query, 20);
  const pageId = res.locals.page._id;
  const [reviews, mine, histogramRows] = await Promise.all([
    PageReviewModel.find({ page: pageId }).sort({ createdAt: -1 }).limit(limit).skip(skip).populate('user'),
    PageReviewModel.findOne({ page: pageId, user: req.userId }).populate('user'),
    PageReviewModel.aggregate([{ $match: { page: pageId } }, { $group: { _id: '$rating', n: { $sum: 1 } } }]),
  ]);
  const histogram = [1, 2, 3, 4, 5].map((star) => histogramRows.find((r: { _id: number; n: number }) => r._id === star)?.n ?? 0);
  res.json({
    reviews: reviews.filter((r: Doc) => r.user).map((r: Doc) => reviewToJson(r, req.userId)),
    mine: mine ? reviewToJson(mine, req.userId) : null,
    summary: { avg: res.locals.page.ratingAvg || 0, count: res.locals.page.ratingCount || 0, histogram },
  });
});

/** Đánh giá (hoặc sửa đánh giá) một trang: 1–5 sao + nhận xét. Quản trị viên không tự đánh giá trang mình; người bị chặn với chủ trang không đánh giá được. */
pagesRouter.post('/:id/reviews', withPage, validate(reviewSchema), async (req, res) => {
  const { page } = res.locals;
  const me = req.userId;
  if (isAdminOf(page, me)) return res.status(403).json({ error: 'Quản trị viên không thể tự đánh giá trang của mình.' });
  if (await isBlockedBetween(me, getId(page.owner))) return res.status(403).json({ error: 'Không thể đánh giá trang này.' });
  const existing = await PageReviewModel.findOne({ page: page._id, user: me }).select('_id');
  const review = await PageReviewModel.findOneAndUpdate({ page: page._id, user: me }, { rating: req.body.rating, text: req.body.text }, { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }).populate('user');
  const summary = await refreshRating(page._id);
  if (!existing) await createNotification({ user: getId(page.owner), actor: me, type: 'system', content: `đã đánh giá ${req.body.rating} sao cho trang "${page.name}" của bạn.`, targetId: page.id, targetType: 'page' });
  res.json({ review: reviewToJson(review, me), summary });
  emitToPageAdmins(page, me);
});

/** Xoá đánh giá của mình. */
pagesRouter.delete('/:id/reviews', withPage, async (req, res) => {
  const { page } = res.locals;
  await PageReviewModel.deleteOne({ page: page._id, user: req.userId });
  const summary = await refreshRating(page._id);
  res.json({ ok: true, summary });
  emitToPageAdmins(page, req.userId);
});

/** Xoá bài của trang (chủ trang + quản trị viên, kể cả bài do người khác đăng). */
pagesRouter.delete('/:id/posts/:postId', withPage, requirePageAdmin, async (req, res) => {
  const post = await PostModel.findOne({ _id: req.params.postId, page: res.locals.page._id });
  if (!post) return res.status(404).json({ error: 'Không tìm thấy bài viết.' });
  await removePagePost(post, req.userId);
  res.json({ ok: true });
});
