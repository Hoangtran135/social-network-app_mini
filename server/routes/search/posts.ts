import { GroupModel } from '../../models/Group';
import { PostModel } from '../../models/Post';
import { SignalModel } from '../../models/Signal';
import { postToJson, getId, Doc } from '../../format';
import { visibleToViewerFilter } from '../../rules/privacyRules';
import { normalizeTag } from '../../utils/hashtags';
import { containsRegex } from '../../utils/regex';
import { POPULATE } from '../posts/helpers';
import { SearchContext } from './context';
import { bestFirst, MAX_CANDIDATES, POINTS, Ranked } from './ranking';

const DAY_MS = 24 * 3_600_000;

/** Bài viết của ai: tôi / bạn bè / nhóm và trang của tôi / bài công khai. */
export const POST_SOURCES = ['me', 'friends', 'communities', 'public'] as const;

/** Bộ lọc bài viết ở trang kết quả tìm kiếm (cột trái, giống Facebook). Bỏ trống = không lọc. */
export interface PostFilters {
  recent?: boolean; // xếp mới nhất trước thay vì theo độ liên quan
  seen?: boolean; // chỉ bài mình đã xem
  year?: number; // năm đăng
  from?: (typeof POST_SOURCES)[number];
  location?: string; // vị trí được gắn thẻ (check-in)
  videosOnly?: boolean; // chỉ bài có video và reel (tab Video)
}

/** Đoạn kết quả cần lấy: bỏ qua `skip` bài đầu, lấy `limit` bài. */
interface PageRange {
  skip: number;
  limit: number;
}

/** Điều kiện "bài của ai" theo bộ lọc from. */
function sourceFilter(from: PostFilters['from'], context: SearchContext) {
  if (from === 'me') return { author: context.me };
  if (from === 'friends') return { author: { $in: [...context.friendIds] } };
  if (from === 'communities') {
    return { $or: [{ group: { $in: [...context.joinedGroupIds] } }, { page: { $in: [...context.followedPageIds] } }] };
  }
  if (from === 'public') return { group: null, privacy: 'public' };
  return {};
}

/** Các điều kiện thêm từ bộ lọc (ghép vào $and của truy vấn). */
async function filterConditions(filters: PostFilters, context: SearchContext) {
  const conditions: object[] = [sourceFilter(filters.from, context)];
  if (filters.videosOnly) conditions.push({ $or: [{ video: { $nin: [null, ''] } }, { kind: 'reel' }] });
  if (filters.year) {
    conditions.push({ createdAt: { $gte: new Date(filters.year, 0, 1), $lt: new Date(filters.year + 1, 0, 1) } });
  }
  if (filters.location) conditions.push({ location: containsRegex(filters.location) });
  if (filters.seen) {
    const seenIds = await SignalModel.distinct('post', { user: context.me, type: { $in: ['view', 'dwell', 'click'] } });
    conditions.push({ _id: { $in: seenIds } });
  }
  return conditions;
}

/** Dùng cho .sort(): bài mới đăng đứng trước. */
function newestFirst(a: Ranked<Doc>, b: Ranked<Doc>) {
  return new Date(b.item.createdAt).getTime() - new Date(a.item.createdAt).getTime();
}

/**
 * Điều kiện "bài mình được xem", viết thẳng trong truy vấn (để 300 ứng viên đều là bài xem được):
 *  - bài thường: của mình, công khai, hoặc "bạn bè" của bạn bè;
 *  - bài nhóm: đã duyệt VÀ ở nhóm công khai hoặc nhóm mình đã tham gia;
 *  - không phải bài mình đã ẩn, không phải của người bị chặn.
 */
async function visiblePostsFilter(context: SearchContext) {
  const { me, friendIds, blockedIds, joinedGroupIds } = context;
  const visibleGroups = await GroupModel.find({ $or: [{ privacy: 'public' }, { _id: { $in: [...joinedGroupIds] } }] }).select('_id');
  const visibleGroupIds = visibleGroups.map((group: Doc) => group._id);
  return {
    hiddenBy: { $ne: me },
    $or: [
      { group: null, ...visibleToViewerFilter(me, friendIds, blockedIds) },
      { group: { $in: visibleGroupIds }, groupStatus: 'approved', author: { $nin: [...blockedIds] } },
    ],
  };
}

function scorePost(post: Doc, context: SearchContext): Ranked<Doc> {
  const authorId = getId(post.author);
  const reasons: string[] = [];
  let score = 0;

  if (post.group && context.joinedGroupIds.has(getId(post.group))) {
    score += POINTS.postInMyGroup;
    reasons.push('Trong nhóm của bạn');
  }
  if (post.page && context.followedPageIds.has(getId(post.page))) {
    score += POINTS.postFromFollowedPage;
    reasons.push('Từ trang bạn theo dõi');
  }
  if (authorId === context.me) {
    score += POINTS.ownPost;
  } else if (context.friendIds.has(authorId)) {
    score += POINTS.friendPost;
    reasons.push('Bạn bè');
  } else if (context.followingIds.has(authorId)) {
    score += POINTS.followingPost;
    reasons.push('Đang theo dõi');
  }
  if (post.kind === 'reel') reasons.push('Reel');

  // Bài mới được tối đa 20 điểm, mỗi ngày giảm 1; cộng thêm theo lượt tương tác
  const ageDays = (Date.now() - new Date(post.createdAt).getTime()) / DAY_MS;
  score += Math.max(0, 20 - ageDays);
  score += 0.5 * post.reactions.length + post.commentsCount;
  return { item: post, score, reasons };
}

/**
 * Tìm bài viết theo nội dung (kèm bộ lọc). Gõ "#dulich" thì tìm cả những bài gắn hashtag đó.
 * Chấm điểm và xếp hạng tối đa 300 ứng viên trước, rồi chỉ nạp tác giả, nhóm, người thả cảm xúc... cho các bài của trang đang xem.
 */
export async function findPosts(context: SearchContext, filters: PostFilters, { skip, limit }: PageRange) {
  const isHashtag = context.query.startsWith('#');
  const text = isHashtag ? context.query.slice(1) : context.query;
  if (!text.trim()) return []; // chỉ gõ "#" thì không có gì để tìm

  const matchesQuery: object[] = [{ content: containsRegex(text) }];
  const tag = isHashtag ? normalizeTag(context.query) : '';
  if (tag) matchesQuery.push({ hashtags: tag });

  const conditions = [{ $or: matchesQuery }, await visiblePostsFilter(context), ...(await filterConditions(filters, context))];
  const posts: Doc[] = await PostModel.find({ $and: conditions })
    .sort({ createdAt: -1 })
    .limit(MAX_CANDIDATES);
  const ranked = posts.map((post) => scorePost(post, context)).sort(filters.recent ? newestFirst : bestFirst);
  const onePage = ranked.slice(skip, skip + limit);
  await PostModel.populate(onePage.map(({ item }) => item), POPULATE);
  return onePage.map(({ item, reasons }) => ({ post: postToJson(item, context.me), reasons }));
}
