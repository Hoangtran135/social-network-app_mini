import { RequestHandler, Router } from 'express';
import { PostModel } from '../../models/Post';
import { CommentModel } from '../../models/Comment';
import { GroupModel } from '../../models/Group';
import { PageModel } from '../../models/Page';
import { pageParams } from '../../utils/pagination';
import { containsRegex } from '../../utils/regex';
import { toCountMap } from '../../utils/counting';
import { logAdminAction } from '../../services/auditLog';
import { Doc, getId } from '../../format';
import { adminPostToJson, adminCommentToJson, adminGroupToJson, adminPageToJson } from './format';
import { findUserIdsByName, PERSON_FIELDS, searchText } from './helpers';
import { removeTarget, RemovableType } from './removal';

// Kiểm duyệt nội dung: danh sách bài viết / reel, bình luận, nhóm, trang và gỡ nội dung vi phạm.

export const adminContentRouter = Router();

/** ?kind= → điều kiện lọc loại bài viết. */
const KIND_FILTERS: Record<string, object> = {
  post: { kind: { $ne: 'reel' }, group: { $exists: false }, page: { $exists: false } },
  reel: { kind: 'reel' },
  group: { group: { $exists: true } },
  page: { page: { $exists: true } },
};

/** Điều kiện tìm bài viết / bình luận: nội dung chứa từ khoá, hoặc do người có tên chứa từ khoá viết. */
async function contentOrAuthorFilter(query: string) {
  if (!query) return {};
  const authorIds = await findUserIdsByName(query);
  return { $or: [{ content: containsRegex(query) }, { author: { $in: authorIds } }] };
}

/** Bài viết. Lọc theo loại bằng ?kind=post|reel|group|page. */
adminContentRouter.get('/posts', async (req, res) => {
  const textFilter = await contentOrAuthorFilter(searchText(req.query.q));
  const filter = { ...KIND_FILTERS[String(req.query.kind)], ...textFilter };
  const { limit, skip } = pageParams(req.query, 30);
  const [posts, total] = await Promise.all([
    PostModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('author group page', PERSON_FIELDS),
    PostModel.countDocuments(filter),
  ]);
  res.json({ posts: posts.map(adminPostToJson), total });
});

/** Bình luận. */
adminContentRouter.get('/comments', async (req, res) => {
  const filter = await contentOrAuthorFilter(searchText(req.query.q));
  const { limit, skip } = pageParams(req.query, 30);
  const [comments, total] = await Promise.all([
    CommentModel.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate('author', PERSON_FIELDS)
      .populate('post', 'content'),
    CommentModel.countDocuments(filter),
  ]);
  res.json({ comments: comments.map(adminCommentToJson), total });
});

/** Số bài viết của từng nhóm / trang trong danh sách (đếm một lần cho tất cả thay vì hỏi database từng cái). */
async function countPostsOf(field: 'group' | 'page', items: Doc[]) {
  const ids = items.map((item) => item._id);
  const rows = await PostModel.aggregate([
    { $match: { [field]: { $in: ids } } },
    { $group: { _id: `$${field}`, count: { $sum: 1 } } },
  ]);
  return toCountMap(rows);
}

/** Nhóm: tìm theo tên hoặc mô tả. */
adminContentRouter.get('/groups', async (req, res) => {
  const query = searchText(req.query.q);
  const regex = containsRegex(query);
  const filter = query ? { $or: [{ name: regex }, { description: regex }] } : {};
  const { limit, skip } = pageParams(req.query, 30);
  const [groups, total] = await Promise.all([
    GroupModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('owner', PERSON_FIELDS),
    GroupModel.countDocuments(filter),
  ]);
  const postCounts = await countPostsOf('group', groups);
  res.json({ groups: groups.map((group: Doc) => adminGroupToJson(group, postCounts.get(getId(group)) ?? 0)), total });
});

/** Trang: tìm theo tên. */
adminContentRouter.get('/pages', async (req, res) => {
  const query = searchText(req.query.q);
  const filter = query ? { name: containsRegex(query) } : {};
  const { limit, skip } = pageParams(req.query, 30);
  const [pages, total] = await Promise.all([
    PageModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate('owner', PERSON_FIELDS),
    PageModel.countDocuments(filter),
  ]);
  const postCounts = await countPostsOf('page', pages);
  res.json({ pages: pages.map((page: Doc) => adminPageToJson(page, postCounts.get(getId(page)) ?? 0)), total });
});

/** Tạo hàm xử lý "gỡ nội dung" cho một loại. Bốn loại làm y hệt nhau nên viết một lần rồi dùng cho cả bốn đường dẫn bên dưới. */
function removeHandler(type: RemovableType): RequestHandler<{ id: string }> {
  return async (req, res) => {
    const removed = await removeTarget(type, req.params.id, req.userId);
    if (!removed) return res.status(404).json({ error: 'Không tìm thấy nội dung.' });
    await logAdminAction(req.userId, `${type}.delete`, type, req.params.id, { ownerId: removed.ownerId });
    res.json({ ok: true });
  };
}
adminContentRouter.delete('/posts/:id', removeHandler('post'));
adminContentRouter.delete('/comments/:id', removeHandler('comment'));
adminContentRouter.delete('/groups/:id', removeHandler('group'));
adminContentRouter.delete('/pages/:id', removeHandler('page'));
