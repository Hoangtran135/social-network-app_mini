// Bước 2 của dữ liệu bổ sung: nhóm và trang có đủ ảnh đại diện / ảnh bìa; tạo thêm nhóm cho đủ TARGET_GROUPS nhóm.
// Mỗi nhóm mới có tên riêng (ghép tên gốc theo chủ đề + phần đuôi), mô tả, nội quy, thành viên, bài viết và bình luận đúng chủ đề.
import { GroupModel } from '../../server/models/Group';
import { GroupMemberModel, ROLE_RANK } from '../../server/models/GroupMember';
import { PageModel } from '../../server/models/Page';
import { PostModel } from '../../server/models/Post';
import { CommentModel } from '../../server/models/Comment';
import { extractHashtags } from '../../server/utils/hashtags';
import { topicIdByLabel, topicLabel, topicsFor } from '../../server/utils/topics';
import { chance, daysAgo, pick, randInt, sample } from '../seedRandom';
import { REACTION_TYPES, groupPostAbout } from '../seedContent';
import { GROUP_STEMS, GROUP_SUFFIXES, groupDescription } from '../seedPhrases';
import { PAGE_IMAGE_TAG, TOPIC_DATA, TOPICS, imageUrl } from '../seedTopics';
import { Id, insertInBatches, log } from '../bulk/helpers';
import { People } from './people';

/** Tổng số nhóm muốn có trong database. */
const TARGET_GROUPS = 300;

let imageSeq = 5000; // đếm riêng để ảnh nhóm khác ảnh bài viết

/** Ảnh đại diện và ảnh bìa theo chủ đề: hai từ khoá ảnh khác nhau của chủ đề nên hai ảnh không trùng. */
function groupImages(topic: string) {
  const [avatarTag, coverTag] = sample(TOPIC_DATA[topic].imageTags, 2);
  imageSeq += 1;
  return { avatar: imageUrl(avatarTag, imageSeq), cover: imageUrl(coverTag ?? avatarTag, imageSeq + 3) };
}

/** Chủ đề (nhãn chữ thường) của một nhóm đã có: theo topics lưu trong nhóm, không có thì đoán theo tên. */
function topicOfGroup(group: { name: string; topics?: string[] }) {
  const topicId = group.topics?.[0] ?? topicsFor(group.name)[0];
  if (topicId) {
    const label = topicLabel(topicId).toLowerCase();
    if (TOPIC_DATA[label]) return label;
  }
  return pick(TOPICS);
}

/** Nhóm và trang chưa có ảnh đại diện / ảnh bìa thì gán ảnh đúng chủ đề / đúng ngành. */
async function fillMissingImages() {
  const groups = await GroupModel.find({ $or: [{ avatar: { $in: [null, ''] } }, { cover: { $in: [null, ''] } }] })
    .select('name topics')
    .lean();
  for (const group of groups) {
    await GroupModel.updateOne({ _id: group._id }, { $set: groupImages(topicOfGroup(group)) });
  }

  const pages = await PageModel.find({ $or: [{ avatar: { $in: [null, ''] } }, { cover: { $in: [null, ''] } }] })
    .select('name')
    .lean();
  for (const page of pages) {
    const tag = PAGE_IMAGE_TAG[page.name] ?? 'shop';
    imageSeq += 1;
    await PageModel.updateOne({ _id: page._id }, { $set: { avatar: imageUrl(tag, imageSeq), cover: imageUrl(tag, imageSeq + 5) } });
  }
  log(`Bổ sung ảnh cho ${groups.length} nhóm và ${pages.length} trang`);
}

/** Mọi tên nhóm có thể ghép (tên gốc + phần đuôi), kèm chủ đề, đã xáo trộn. */
function candidateNames() {
  const candidates: { name: string; topic: string }[] = [];
  for (const [topic, stems] of Object.entries(GROUP_STEMS)) {
    for (const stem of stems) {
      for (const suffix of GROUP_SUFFIXES) candidates.push({ name: `${stem} ${suffix}`, topic });
    }
  }
  return sample(candidates, candidates.length);
}

/** Vai trò theo vị trí trong danh sách thành viên: người đầu là chủ nhóm, 1–2 người kế là quản trị viên. */
function roleAt(position: number, adminCount: number) {
  if (position === 0) return 'owner' as const;
  if (position <= adminCount) return 'admin' as const;
  return 'member' as const;
}

/** Cảm xúc ngẫu nhiên từ các thành viên nhóm. */
function reactionsFrom(members: Id[]) {
  return sample(members, randInt(0, Math.min(25, members.length))).map((userId) => ({ type: pick(REACTION_TYPES), userId }));
}

/** Tạo thêm nhóm cho đủ TARGET_GROUPS, kèm thành viên, bài viết và bình luận. */
async function createMoreGroups(people: People) {
  const existing = await GroupModel.find().select('name').lean();
  const missing = TARGET_GROUPS - existing.length;
  if (missing <= 0) {
    log(`Đã có ${existing.length} nhóm, không cần tạo thêm`);
    return;
  }

  const usedNames = new Set(existing.map((group) => group.name));
  const plans = candidateNames()
    .filter((candidate) => !usedNames.has(candidate.name))
    .slice(0, missing);

  // 1. Nhóm
  const groupDocs = plans.map(({ name, topic }) => {
    const isPrivate = chance(0.25);
    return {
      name,
      ...groupDescription(name, topic),
      ...groupImages(topic),
      privacy: isPrivate ? 'private' : 'public',
      joinQuestions: isPrivate ? ['Vì sao bạn muốn tham gia nhóm?', `Bạn đã biết gì về ${topic}?`] : [],
      postApproval: chance(0.2),
      topics: [topicIdByLabel(topic)],
      owner: pick(people.bulk),
      createdAt: daysAgo(400),
    };
  });
  const groups = await insertInBatches<{ _id: Id; owner: Id }>(GroupModel, groupDocs);

  // 2. Thành viên: chủ nhóm + 15–150 người; tài khoản chính (xuanhoang) có mặt ở khoảng 1/4 số nhóm, các tài khoản demo khác thỉnh thoảng
  const memberDocs = [];
  const rosters: Id[][] = [];
  for (const group of groups) {
    const others = people.bulk.filter((id) => String(id) !== String(group.owner));
    const roster = [group.owner, ...sample(others, randInt(15, 150))];
    if (chance(0.25)) roster.push(people.main);
    for (const demoId of people.demo) {
      if (String(demoId) !== String(people.main) && chance(0.06)) roster.push(demoId);
    }
    rosters.push(roster);
    const adminCount = randInt(1, 2);
    for (let position = 0; position < roster.length; position++) {
      const role = roleAt(position, adminCount);
      memberDocs.push({ group: group._id, user: roster[position], role, rank: ROLE_RANK[role], status: 'active', createdAt: daysAgo(300) });
    }
  }
  await insertInBatches(GroupMemberModel, memberDocs);
  await GroupModel.bulkWrite(
    groups.map((group, i) => ({ updateOne: { filter: { _id: group._id }, update: { $set: { membersCount: rosters[i].length } } } }))
  );

  // 3. Bài viết trong nhóm (4–14 bài mỗi nhóm), bài đầu của chủ nhóm được ghim
  const postDocs: Record<string, unknown>[] = [];
  const commentPools: string[][] = [];
  const postRosters: Id[][] = [];
  for (let i = 0; i < groups.length; i++) {
    const topic = plans[i].topic;
    const postCount = randInt(4, 14);
    for (let n = 0; n < postCount; n++) {
      const { fields, comments } = groupPostAbout(topic);
      const isFirst = n === 0;
      let author = pick(rosters[i]);
      if (isFirst) author = groups[i].owner;
      const content = String(fields.content);
      postDocs.push({
        ...fields,
        author,
        privacy: 'only_me',
        group: groups[i]._id,
        groupStatus: 'approved',
        pinned: isFirst && chance(0.6),
        topics: topicsFor(content),
        hashtags: extractHashtags(content),
        reactions: reactionsFrom(rosters[i]),
        createdAt: daysAgo(200),
      });
      commentPools.push(comments);
      postRosters.push(rosters[i]);
    }
  }
  const posts = await insertInBatches<{ _id: Id; createdAt: Date }>(PostModel, postDocs);

  // 4. Bình luận của thành viên (0–6 mỗi bài), sau thời điểm đăng bài
  const commentDocs = [];
  const commentCounts: number[] = [];
  for (let i = 0; i < posts.length; i++) {
    const count = randInt(0, 6);
    commentCounts.push(count);
    for (let n = 0; n < count; n++) {
      const createdAt = new Date(posts[i].createdAt.getTime() + randInt(1, 72) * 3_600_000);
      commentDocs.push({ post: posts[i]._id, author: pick(postRosters[i]), content: pick(commentPools[i]), createdAt });
    }
  }
  await insertInBatches(CommentModel, commentDocs);
  await PostModel.bulkWrite(
    posts.map((post, i) => ({ updateOne: { filter: { _id: post._id }, update: { $set: { commentsCount: commentCounts[i] } } } })),
    { timestamps: false }
  );

  log(`Tạo thêm ${groups.length} nhóm, ${memberDocs.length} lượt tham gia, ${posts.length} bài và ${commentDocs.length} bình luận trong nhóm`);
}

export async function seedGroupsAndPages(people: People) {
  await fillMissingImages();
  await createMoreGroups(people);
}
