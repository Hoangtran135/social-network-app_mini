import { Router } from 'express';
import { PostModel } from '../../models/Post';
import { UserModel } from '../../models/User';
import { FollowModel } from '../../models/Follow';
import { PageFollowModel } from '../../models/PageFollow';
import { GroupMemberModel } from '../../models/GroupMember';
import { postToJson, Doc } from '../../format';
import { getFriendAndBlockedIds, visibleToViewerFilter } from '../../rules/privacyRules';
import { pageParams } from '../../utils/pagination';
import { normalizeTag } from '../../utils/hashtags';
import { rankPosts, ScoredPost } from '../../recommend';
import { POPULATE } from './helpers';

// Các DANH SÁCH bài viết: bảng tin, "Dành cho bạn", kỷ niệm, đã lưu.
// Quyền xem được viết thẳng vào điều kiện tìm (filter) chứ không lọc sau khi lấy: nhờ vậy mỗi trang luôn đủ số bài.

export const postFeedRouter = Router();

/** Bài thường: không phải bài trong nhóm (chỉ xem ở trang nhóm) và không phải reel (chỉ xem ở mục Reels). */
const NORMAL_POSTS = { group: null, kind: { $ne: 'reel' } };
const RECOMMEND_CANDIDATES = 300; // chỉ chấm điểm 300 bài mới nhất để luôn nhanh
const CIRCLE_CANDIDATES = 100; // cộng thêm 100 bài mới nhất của bạn bè và người mình theo dõi
const COMMUNITY_CANDIDATES = 60; // và 60 bài mới nhất của trang mình theo dõi, 60 bài của nhóm mình tham gia

/**
 * Bảng tin, mới nhất trước. Tham số tuỳ chọn:
 *   ?tag=<hashtag>      chỉ lấy bài có hashtag đó (kèm total = tổng số bài)
 *   ?before=<thời gian> chỉ lấy bài cũ hơn mốc này. Khi cuộn xuống, giao diện gửi thời gian của bài cuối cùng đã có;
 *                       nhờ vậy dù vừa có bài mới đăng thì trang kế vẫn không bị trùng hay sót bài (dùng ?skip= thì bị lệch).
 */
postFeedRouter.get('/', async (req, res) => {
  const me = req.userId;
  const { limit, skip } = pageParams(req.query, 30);
  const { friendIds, blockedIds } = await getFriendAndBlockedIds(me);
  const filter: Record<string, unknown> = {
    ...visibleToViewerFilter(me, friendIds, blockedIds),
    ...NORMAL_POSTS,
    hiddenBy: { $ne: me },
  };

  if (req.query.tag !== undefined) {
    const tag = normalizeTag(req.query.tag);
    if (!tag) return res.json({ posts: [], total: 0 }); // tag không hợp lệ → không có bài nào
    filter.hashtags = tag;
  }

  const before = new Date(String(req.query.before));
  const hasValidBefore = !Number.isNaN(before.getTime());
  if (hasValidBefore) filter.createdAt = { $lt: before };

  const posts = await PostModel.find(filter).sort({ createdAt: -1 }).limit(limit).skip(skip).populate(POPULATE);
  const total = filter.hashtags ? await PostModel.countDocuments(filter) : undefined; // bảng tin thường không cần đếm (tốn thời gian)
  res.json({ posts: posts.map((post: Doc) => postToJson(post, me)), total });
});

/**
 * Bảng tin ở trang chủ: lấy các bài xem được mới nhất (bài công khai, của chính mình) cộng các bài mới nhất của bạn bè,
 * người mình theo dõi, trang mình theo dõi và nhóm mình tham gia
 * rồi xếp theo độ hợp với người xem (cách chấm điểm: server/recommend/posts.ts). Mỗi bài kèm chủ đề trùng sở thích.
 */
postFeedRouter.get('/recommended', async (req, res) => {
  const me = req.userId;
  const { limit, skip } = pageParams(req.query, 20);
  const { friendIds, blockedIds } = await getFriendAndBlockedIds(me);
  const filter = {
    ...visibleToViewerFilter(me, friendIds, blockedIds),
    ...NORMAL_POSTS,
    hiddenBy: { $ne: me },
  };
  const [follows, pageFollows, memberships] = await Promise.all([
    FollowModel.find({ follower: me }).select('following').lean(),
    PageFollowModel.find({ user: me }).select('page').lean(),
    GroupMemberModel.find({ user: me, status: 'active' }).select('group').lean(),
  ]);
  const circleIds = [...friendIds, ...follows.map((follow: Doc) => String(follow.following))];
  const newest = { createdAt: -1 } as const;
  // Bài trong nhóm luôn để privacy = 'only_me' (xem server/models/Post.ts) nên phải lấy riêng: đã duyệt, của nhóm mình đang ở
  const groupFilter = {
    group: { $in: memberships.map((member: Doc) => member.group) },
    groupStatus: 'approved',
    kind: { $ne: 'reel' },
    hiddenBy: { $ne: me },
    author: { $nin: [...blockedIds] },
  };
  const [newestPosts, circlePosts, pagePosts, groupPosts, user] = await Promise.all([
    PostModel.find(filter).sort(newest).limit(RECOMMEND_CANDIDATES).populate(POPULATE),
    // Hệ thống nhiều bài thì 300 bài mới nhất có thể toàn của người lạ → lấy riêng bài của bạn bè / người theo dõi để luôn có mặt
    PostModel.find({ ...filter, author: { $in: circleIds } }).sort(newest).limit(CIRCLE_CANDIDATES).populate(POPULATE),
    PostModel.find({ ...filter, page: { $in: pageFollows.map((follow: Doc) => follow.page) } }).sort(newest).limit(COMMUNITY_CANDIDATES).populate(POPULATE),
    PostModel.find(groupFilter).sort(newest).limit(COMMUNITY_CANDIDATES).populate(POPULATE),
    UserModel.findById(me).select('interests'),
  ]);
  // Gộp các nguồn, mỗi bài một lần
  const posts: Doc[] = [];
  const addedIds = new Set<string>();
  for (const post of [...newestPosts, ...circlePosts, ...pagePosts, ...groupPosts]) {
    if (addedIds.has(String(post._id))) continue;
    addedIds.add(String(post._id));
    posts.push(post);
  }
  const candidates = posts.filter((post: Doc) => !post.author?.banned); // không gợi ý bài của tài khoản bị khoá
  const ranked = await rankPosts(me, candidates, user?.interests);

  const toJson = ({ post, matchedTopics, exploration, why, source }: ScoredPost) => ({
    ...postToJson(post, me),
    matchedTopics,
    exploration,
    why,
    feedSource: source,
  });
  res.json({ posts: ranked.slice(skip, skip + limit).map(toJson), hasMore: skip + limit < ranked.length });
});

/** Kỷ niệm: bài của mình đăng đúng ngày này của các năm trước. */
postFeedRouter.get('/memories', async (req, res) => {
  const now = new Date();
  const startOfThisYear = new Date(now.getFullYear(), 0, 1);
  const oldPosts = await PostModel.find({ ...NORMAL_POSTS, author: req.userId, createdAt: { $lt: startOfThisYear } })
    .sort({ createdAt: -1 })
    .populate(POPULATE);
  const isSameDay = (date: Date) => date.getDate() === now.getDate() && date.getMonth() === now.getMonth();
  const memories = oldPosts.filter((post: Doc) => isSameDay(post.createdAt));
  res.json({ posts: memories.map((post: Doc) => postToJson(post, req.userId)) });
});

/** Bài viết mình đã lưu, mới nhất trước. total = tổng số bài đã lưu, để giao diện biết còn bài chưa tải. */
postFeedRouter.get('/saved', async (req, res) => {
  const me = req.userId;
  const { limit, skip } = pageParams(req.query, 20);
  const { friendIds, blockedIds } = await getFriendAndBlockedIds(me);
  const filter = { ...visibleToViewerFilter(me, friendIds, blockedIds), savedBy: me, group: null };
  const [posts, total] = await Promise.all([
    PostModel.find(filter).sort({ createdAt: -1 }).limit(limit).skip(skip).populate(POPULATE),
    PostModel.countDocuments(filter),
  ]);
  res.json({ posts: posts.map((post: Doc) => postToJson(post, me)), total });
});
