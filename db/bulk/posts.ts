// Bước 5 của dữ liệu lớn: 10.000 bài viết gồm bài thường (nhiều kiểu), bài trong nhóm, bài của trang và reel.
import { PostModel } from '../../server/models/Post';
import { extractHashtags } from '../../server/utils/hashtags';
import { TOPIC_IDS, topicsFor } from '../../server/utils/topics';
import { chance, daysAgo, pick, randInt, sample } from '../seed-random';
import { REACTION_TYPES, VIDEOS, groupPost, normalPost, pagePost, pollPostFields, reelPost } from '../seed-content';
import { GENERAL_COMMENTS } from '../seed-topics';
import { Id, POSTS, insertInBatches, log } from './helpers';
import { SeededGroup } from './groups';
import { SeededPage } from './pages';
import { BulkUsers } from './users';

/** Cơ cấu 10.000 bài: bài thường 72%, bài trong nhóm 16%, bài của trang 8%, phần còn lại (4%) là reel. */
const SHARE = { normal: 0.72, group: 0.16, page: 0.08 };

/** Bình luận cho bài thăm dò ý kiến (nêu lựa chọn của mình). */
const POLL_COMMENTS = [
  'Mình chọn phương án đầu tiên!',
  'Khó chọn quá, mỗi cái một vẻ.',
  'Mình bình chọn rồi nhé, kết quả thú vị ghê.',
  ...GENERAL_COMMENTS,
];

/** Bài đã tạo + danh sách câu bình luận hợp với nội dung bài (bước bình luận sẽ chọn từ đây). */
export type SeededPost = { _id: Id; group?: Id; commentPool: string[] };

/**
 * Cảm xúc ngẫu nhiên của một bài: ~30% bài chưa có ai thả, còn lại 1–14 người, mỗi người một cảm xúc.
 * Khoảng 70% người thả lấy từ `interested` (người thích đúng chủ đề của bài) — như thật: ai thích làm đẹp thì hay thích bài làm đẹp.
 */
function randomReactions(users: Id[], interested: Id[]) {
  let count = 0;
  if (!chance(0.3)) count = randInt(1, 14);

  const fromInterested = sample(interested, Math.round(count * 0.7));
  const fromAnyone = sample(users, count - fromInterested.length);

  // Bỏ người bị chọn trùng (một người chỉ thả một cảm xúc)
  const seenIds = new Set<string>();
  const reactors: Id[] = [];
  for (const userId of [...fromInterested, ...fromAnyone]) {
    if (seenIds.has(String(userId))) continue;
    seenIds.add(String(userId));
    reactors.push(userId);
  }
  return reactors.map((userId) => ({ type: pick(REACTION_TYPES), userId }));
}

/** Số bài của từng loại, tổng đúng bằng POSTS. */
function countByKind() {
  const normal = Math.round(POSTS * SHARE.normal);
  const group = Math.round(POSTS * SHARE.group);
  const page = Math.round(POSTS * SHARE.page);
  const reel = POSTS - normal - group - page;
  return { normal, group, page, reel };
}

export async function createPosts(users: BulkUsers, groups: SeededGroup[], pages: SeededPage[]): Promise<SeededPost[]> {
  const userIds = users.ids;
  const stringIds = userIds.map(String);
  const counts = countByKind();

  // Với mỗi chủ đề: những người đã chọn chủ đề đó lúc đăng ký (để người thả cảm xúc thiên về người cùng sở thích)
  const interestedIn = new Map<string, Id[]>();
  for (const topic of TOPIC_IDS) {
    const fans = userIds.filter((id) => users.interests.get(String(id))?.includes(topic));
    interestedIn.set(topic, fans);
  }

  const posts: Record<string, unknown>[] = [];
  const commentPools: string[][] = []; // song song với `posts`: commentPools[i] là các câu bình luận hợp với posts[i]

  /** Thêm một bài: tự gán chủ đề theo nội dung (đúng như server làm khi đăng bài thật), thời điểm và cảm xúc ngẫu nhiên. */
  function addPost(fields: Record<string, unknown>, comments: string[]) {
    const topics = topicsFor(String(fields.content ?? ''));
    const interested: Id[] = [];
    for (const topic of topics) interested.push(...(interestedIn.get(topic) ?? []));
    // `...fields` đứng sau nên nếu bài đã có createdAt riêng (ví dụ bài thăm dò) thì giữ giá trị đó
    posts.push({ createdAt: daysAgo(365), topics, reactions: randomReactions(userIds, interested), ...fields });
    commentPools.push(comments);
  }

  // 1. Bài thường của người dùng (~2,5% là bài thăm dò ý kiến)
  for (let i = 0; i < counts.normal; i++) {
    const author = pick(userIds);
    if (chance(0.025)) {
      const poll = pollPostFields(stringIds);
      addPost({ ...poll, author, privacy: 'public', createdAt: daysAgo(60) }, POLL_COMMENTS);
      continue;
    }
    const { post, comments } = normalPost({ authorId: String(author), userIds: stringIds, names: users.names });
    addPost({ ...post, author }, comments);
  }

  // 2. Bài trong nhóm. Một số bài do chủ nhóm đăng: có thể được ghim (tối đa 3 bài mỗi nhóm) hoặc là thông báo
  const pinnedPerGroup = new Map<string, number>();
  for (let i = 0; i < counts.group; i++) {
    const group = pick(groups);
    const isOwnerPost = chance(0.08);
    const pinnedSoFar = pinnedPerGroup.get(String(group.id)) ?? 0;
    let pinned = false;
    if (isOwnerPost && pinnedSoFar < 3) pinned = chance(0.4);
    if (pinned) pinnedPerGroup.set(String(group.id), pinnedSoFar + 1);

    const groupFields = { privacy: 'only_me', group: group.id, groupStatus: 'approved' };
    if (chance(0.04)) {
      const poll = pollPostFields(stringIds);
      addPost({ ...poll, author: pick(group.members), ...groupFields }, POLL_COMMENTS);
      continue;
    }
    const { fields, comments } = groupPost(group.name);
    let author = group.members[0]; // members[0] là chủ nhóm
    if (!isOwnerPost) author = pick(group.members);
    let announcement = false;
    if (isOwnerPost && !pinned) announcement = chance(0.3);
    addPost({ ...fields, author, ...groupFields, pinned, announcement }, comments);
  }

  // 3. Bài của trang (do chủ trang đăng). Bài đầu tiên của mỗi trang được ghim
  for (let i = 0; i < counts.page; i++) {
    const page = pick(pages);
    if (chance(0.04)) {
      const poll = pollPostFields(stringIds);
      addPost({ ...poll, author: page.owner, privacy: 'public', page: page.id }, POLL_COMMENTS);
      continue;
    }
    const { fields, comments } = pagePost(page.name);
    const isFirstRound = i < pages.length;
    addPost({ ...fields, author: page.owner, privacy: 'public', page: page.id, pinned: isFirstRound }, comments);
  }

  // 4. Reel (video ngắn): 80% công khai, 20% chỉ bạn bè
  for (let i = 0; i < counts.reel; i++) {
    const { content, comments } = reelPost();
    const author = pick(userIds);
    const video = pick(VIDEOS);
    let privacy = 'friends';
    if (chance(0.8)) privacy = 'public';
    addPost({ author, kind: 'reel', video, content, privacy, viewsCount: randInt(0, 5000) }, comments);
  }

  // Hashtag lưu sẵn trong bài (server tự tính khi đăng bài thật) để trang #hashtag và tìm kiếm tìm được
  const postsWithHashtags = posts.map((post) => ({ ...post, hashtags: extractHashtags(String(post.content)) }));
  const created = await insertInBatches<{ _id: Id; group?: Id }>(PostModel, postsWithHashtags);
  log(`${created.length} bài viết (${counts.normal} thường, ${counts.group} trong nhóm, ${counts.page} của trang, ${counts.reel} reel)`);

  return created.map((post, i) => ({ _id: post._id, group: post.group, commentPool: commentPools[i] }));
}
