import { GroupModel } from '../../models/Group';
import { PostModel } from '../../models/Post';
import { postToJson, getId, Doc } from '../../format';
import { visibleToViewerFilter } from '../../rules/privacyRules';
import { normalizeTag } from '../../utils/hashtags';
import { containsRegex } from '../../utils/regex';
import { POPULATE } from '../posts/helpers';
import { SearchContext } from './context';
import { bestFirst, MAX_CANDIDATES, POINTS, Ranked } from './ranking';

const DAY_MS = 24 * 3_600_000;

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

function scorePost(post: Doc, context: SearchContext): Ranked<ReturnType<typeof postToJson>> {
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
  return { item: postToJson(post, context.me), score, reasons };
}

/** Tìm bài viết theo nội dung. Gõ "#dulich" thì tìm cả những bài gắn hashtag đó. */
export async function findPosts(context: SearchContext) {
  const isHashtag = context.query.startsWith('#');
  const text = isHashtag ? context.query.slice(1) : context.query;
  if (!text.trim()) return []; // chỉ gõ "#" thì không có gì để tìm

  const matchesQuery: object[] = [{ content: containsRegex(text) }];
  const tag = isHashtag ? normalizeTag(context.query) : '';
  if (tag) matchesQuery.push({ hashtags: tag });

  const posts: Doc[] = await PostModel.find({ $and: [{ $or: matchesQuery }, await visiblePostsFilter(context)] })
    .sort({ createdAt: -1 })
    .limit(MAX_CANDIDATES)
    .populate(POPULATE);
  return posts.map((post) => scorePost(post, context)).sort(bestFirst);
}
