import { Router } from 'express';
import { requireAuth } from '../../jwtAuth';
import { pageParams } from '../../utils/pagination';
import { loadSearchContext } from './context';
import { findPeople } from './people';
import { findGroups } from './groups';
import { findPages } from './pages';
import { findPosts, PostFilters, POST_SOURCES } from './posts';
import { findEvents } from './events';

// API tìm kiếm tổng hợp: GET /api/search?q=từ-khoá&type=all|people|groups|pages|posts|videos|events
// Bộ lọc bài viết (type=posts / videos): recent=1 (mới nhất trước), seen=1 (bài đã xem), year=2026,
// from=me|friends|communities|public, location=Hà Nội.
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
//   people.ts, groups.ts, pages.ts, posts.ts, events.ts — tìm từng loại (tab Video dùng posts.ts với videosOnly)

export const searchRouter = Router();
searchRouter.use(requireAuth);

const PREVIEW_COUNT = 5;
const MAX_QUERY_LENGTH = 100;
const TYPES = ['people', 'groups', 'pages', 'posts', 'videos', 'events'];
const MAX_LOCATION_LENGTH = 60;

/** Đọc bộ lọc bài viết từ query string; giá trị lạ thì bỏ qua (không báo lỗi). */
function readPostFilters(query: Record<string, unknown>): PostFilters {
  const filters: PostFilters = {};
  if (query.recent === '1') filters.recent = true;
  if (query.seen === '1') filters.seen = true;
  const year = Number(query.year);
  if (Number.isInteger(year) && year >= 2000 && year <= 2100) filters.year = year;
  const from = POST_SOURCES.find((source) => source === query.from);
  if (from) filters.from = from;
  if (typeof query.location === 'string' && query.location.trim()) filters.location = query.location.trim().slice(0, MAX_LOCATION_LENGTH);
  return filters;
}

searchRouter.get('/', async (req, res) => {
  const query = typeof req.query.q === 'string' ? req.query.q.trim().slice(0, MAX_QUERY_LENGTH) : '';
  if (!query) return res.json({ query: '', people: [], groups: [], pages: [], posts: [], videos: [], events: [] });

  const type = String(req.query.type);
  const searchAll = !TYPES.includes(type);
  const { limit, skip } = searchAll ? { limit: PREVIEW_COUNT, skip: 0 } : pageParams(req.query, 20);
  const onePage = <T>(items: T[]) => items.slice(skip, skip + limit);

  // Chỉ tìm những loại được yêu cầu, và tìm cùng lúc cho nhanh. Tab "Tất cả" không có mục Video riêng (video đã nằm trong bài viết).
  const context = await loadSearchContext(req.userId, query);
  const filters = readPostFilters(req.query);
  const [people, groups, pages, posts, videos, events] = await Promise.all([
    searchAll || type === 'people' ? findPeople(context) : [],
    searchAll || type === 'groups' ? findGroups(context) : [],
    searchAll || type === 'pages' ? findPages(context) : [],
    searchAll || type === 'posts' ? findPosts(context, filters) : [],
    type === 'videos' ? findPosts(context, { ...filters, videosOnly: true }) : [],
    searchAll || type === 'events' ? findEvents(context) : [],
  ]);

  res.json({
    query,
    people: onePage(people).map(({ item, reasons }) => ({ user: item, reasons })),
    groups: onePage(groups).map(({ item, reasons }) => ({ group: item, reasons })),
    pages: onePage(pages).map(({ item, reasons }) => ({ page: item, reasons })),
    posts: onePage(posts).map(({ item, reasons }) => ({ post: item, reasons })),
    videos: onePage(videos).map(({ item, reasons }) => ({ post: item, reasons })),
    events: onePage(events).map(({ item, reasons }) => ({ ...item, reasons })),
  });
});
