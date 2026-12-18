// Bước 6 của dữ liệu lớn: bình luận cho khoảng 60% số bài (mỗi bài 1–4 bình luận hợp với nội dung).
import { CommentModel } from '../../server/models/Comment';
import { PostModel } from '../../server/models/Post';
import { daysAgo, pick, randInt, sample } from '../seed-random';
import { BATCH, Id, countBy, insertInBatches, log, splitIntoChunks } from './helpers';
import { SeededGroup } from './groups';
import { SeededPost } from './posts';

export async function createComments(userIds: Id[], posts: SeededPost[], groups: SeededGroup[]) {
  // Bảng tra: id nhóm → danh sách thành viên
  const membersOf = new Map<string, Id[]>();
  for (const group of groups) membersOf.set(String(group.id), group.members);

  const docs = [];
  for (const post of sample(posts, Math.round(posts.length * 0.6))) {
    // Bình luận ở bài nhóm do chính thành viên nhóm viết (đúng với luật quyền của server)
    let writers = userIds;
    if (post.group) writers = membersOf.get(String(post.group)) ?? userIds;

    const commentCount = randInt(1, 4);
    for (let i = 0; i < commentCount; i++) {
      docs.push({ post: post._id, author: pick(writers), content: pick(post.commentPool), createdAt: daysAgo(300) });
    }
  }
  await insertInBatches(CommentModel, docs);

  // Cập nhật số bình luận lưu sẵn trong mỗi bài (ghi theo từng lô cho nhẹ)
  const commentsPerPost = countBy(docs, (doc) => String(doc.post));
  for (const chunk of splitIntoChunks([...commentsPerPost], BATCH)) {
    const updates = chunk.map(([postId, count]) => ({
      updateOne: { filter: { _id: postId }, update: { $set: { commentsCount: count } } },
    }));
    await PostModel.bulkWrite(updates);
  }

  log(`${docs.length} bình luận`);
}
