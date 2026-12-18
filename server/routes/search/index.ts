import { Router } from 'express';
import { requireAuth } from '../../jwtAuth';
import { pageParams } from '../../utils/pagination';
import { loadSearchContext } from './context';
import { findPeople } from './people';
import { findGroups } from './groups';
import { findPages } from './pages';
import { findPosts } from './posts';

// API tìm kiếm tổng hợp: GET /api/search?q=từ-khoá&type=all|people|groups|pages|posts
//
// Quy tắc:
//  1. Chỉ trả những gì người tìm được phép thấy (quyền riêng tư của bài viết / nhóm, người bị chặn; không tìm theo email).
//  2. Xếp theo quan hệ trước: bạn bè, người đang theo dõi, nhóm đã tham gia... lên đầu. Cùng mức quan hệ thì xét độ khớp từ khoá.
//  3. Mỗi kết quả kèm "reasons" (vd "Bạn bè", "3 bạn chung") để giao diện giải thích vì sao nó xuất hiện.
//  4. type=all: mỗi loại tối đa 5 kết quả. Chọn một loại: mặc định 20 kết quả, có ?limit & ?skip.
//
// Các file:
//   context.ts — quan hệ của người tìm (bạn bè, nhóm, trang...) cần cho việc lọc và xếp hạng
//   ranking.ts — điểm cho từng loại quan hệ và độ khớp từ khoá
//   people.ts, groups.ts, pages.ts, posts.ts — tìm từng loại

export const searchRouter = Router();
searchRouter.use(requireAuth);

const PREVIEW_COUNT = 5;
const MAX_QUERY_LENGTH = 100;
const TYPES = ['people', 'groups', 'pages', 'posts'];

searchRouter.get('/', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, MAX_QUERY_LENGTH) : '';
  if (!query) return res.json({ query: '', people: [], groups: [], pages: [], posts: [] });

  const type = String(req.query.type);
  const searchAll = !TYPES.includes(type);
  const { limit, skip } = searchAll ? { limit: PREVIEW_COUNT, skip: 0 } : pageParams(req.query, 20);
  const onePage = <T>(items: T[]) => items.slice(skip, skip + limit);

  // Chỉ tìm những loại được yêu cầu, và tìm cùng lúc cho nhanh
  const context = await loadSearchContext(req.userId, query);
  const [people, groups, pages, posts] = await Promise.all([
    searchAll || type === 'people' ? findPeople(context) : [],
    searchAll || type === 'groups' ? findGroups(context) : [],
    searchAll || type === 'pages' ? findPages(context) : [],
    searchAll || type === 'posts' ? findPosts(context) : [],
  ]);

  res.json({
    query,
    people: onePage(people).map(({ item, reasons }) => ({ user: item, reasons })),
    groups: onePage(groups).map(({ item, reasons }) => ({ group: item, reasons })),
    pages: onePage(pages).map(({ item, reasons }) => ({ page: item, reasons })),
    posts: onePage(posts).map(({ item, reasons }) => ({ post: item, reasons })),
  });
});
