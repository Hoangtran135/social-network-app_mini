import { Router } from 'express';
import { PageModel, PAGE_POPULATE } from '../../models/Page';
import { PageFollowModel } from '../../models/PageFollow';
import { UserModel } from '../../models/User';
import { validate, createPageSchema, updatePageSchema } from '../../validation';
import { pageToJson, getId, Doc } from '../../format';
import { pageParams } from '../../utils/pagination';
import { TOPIC_IDS, topicsFor } from '../../utils/topics';
import { containsRegex } from '../../utils/regex';
import { removePage } from '../../services/contentRemoval';
import { rankPages } from '../../recommend';
import { emitToPageAdmins, requirePageAdmin, requirePageOwner, withPage } from './helpers';

// Danh sách trang, gợi ý, tạo, xem, sửa, xoá trang.

export const pageCoreRouter = Router();

const MAX_SUGGESTIONS = 20;

/** Trang gợi ý theo sở thích và bạn bè đang theo dõi (phải đặt trước '/:id'). */
pageCoreRouter.get('/suggested', async (req, res) => {
  const me = req.userId;
  const limit = Math.min(Number(req.query.limit) || 6, MAX_SUGGESTIONS);
  const user = await UserModel.findById(me).select('interests');
  const ranked = await rankPages(me, user?.interests ?? [], limit);
  res.json({ pages: ranked.map(({ item, reasons }) => ({ ...pageToJson(item, me, false), reasons })) });
});

/**
 * Danh sách trang. Tham số:
 *   ?scope=mine      trang mình quản trị        ?q=     tìm theo tên
 *   ?scope=following trang mình đang theo dõi    ?topic= lọc theo chủ đề
 *   (không có scope) khám phá: trang mình chưa theo dõi và không quản trị
 */
pageCoreRouter.get('/', async (req, res) => {
  const me = req.userId;
  const { limit, skip } = pageParams(req.query, 30);
  const { scope, topic } = req.query;
  const keyword = typeof req.query.q === 'string' ? req.query.q.trim() : '';

  const follows = await PageFollowModel.find({ user: me }).select('page');
  const followedIds = follows.map((follow: Doc) => getId(follow.page));

  const filter: Record<string, unknown> = {};
  if (keyword) filter.name = containsRegex(keyword);
  if (typeof topic === 'string' && TOPIC_IDS.includes(topic)) filter.topics = topic;
  if (scope === 'mine') {
    filter.$or = [{ owner: me }, { admins: me }, { editors: me }, { moderators: me }];
  } else if (scope === 'following') {
    filter._id = { $in: followedIds };
  } else {
    filter._id = { $nin: followedIds };
    filter.owner = { $ne: me };
    filter.admins = { $ne: me };
    filter.editors = { $ne: me };
    filter.moderators = { $ne: me };
  }

  // Trang của mình: mới tạo trước. Còn lại: đông người theo dõi trước.
  const sort: Record<string, 1 | -1> = scope === 'mine' ? { createdAt: -1 } : { followersCount: -1, createdAt: -1 };
  const pages = await PageModel.find(filter).sort(sort).limit(limit).skip(skip).populate(PAGE_POPULATE);
  res.json({ pages: pages.map((page: Doc) => pageToJson(page, me, followedIds.includes(getId(page)))) });
});

/** Tạo trang: người tạo là chủ trang. */
pageCoreRouter.post('/', validate(createPageSchema), async (req, res) => {
  const { name, description, topics, cta } = req.body;
  const page = await PageModel.create({
    ...req.body,
    cta: cta ?? undefined,
    topics: topicsFor(`${name} ${description}`, topics),
    owner: req.userId,
  });
  await page.populate(PAGE_POPULATE);
  res.json({ page: pageToJson(page, req.userId, false) });
});

/** Xem một trang. */
pageCoreRouter.get('/:id', withPage, (req, res) => {
  const { page, following } = res.locals;
  res.json({ page: pageToJson(page, req.userId, following) });
});

/** Sửa trang (chủ trang + quản trị viên). Chỉ gửi lên những trường cần đổi. */
pageCoreRouter.patch('/:id', withPage, requirePageAdmin, validate(updatePageSchema), async (req, res) => {
  const { page, following } = res.locals;
  const { cta, ...fields } = req.body;
  Object.assign(page, fields);
  if (cta !== undefined) page.cta = cta ?? undefined; // gửi null = gỡ nút kêu gọi hành động

  // Tên, mô tả hoặc chủ đề thay đổi → gán lại chủ đề cho trang
  const needsNewTopics = fields.name !== undefined || fields.description !== undefined || fields.topics !== undefined;
  if (needsNewTopics) page.topics = topicsFor(`${page.name} ${page.description}`, fields.topics);

  await page.save();
  res.json({ page: pageToJson(page, req.userId, following) });
  emitToPageAdmins(page, req.userId);
});

/** Xoá trang (chỉ chủ trang): xoá cả bài viết, bình luận, lượt theo dõi và đánh giá. */
pageCoreRouter.delete('/:id', withPage, requirePageOwner, async (_req, res) => {
  await removePage(res.locals.page);
  res.json({ ok: true });
});
