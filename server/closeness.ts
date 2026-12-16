import mongoose from 'mongoose';
import { PostModel } from './models/Post';
import { CommentModel } from './models/Comment';
import { MessageModel } from './models/Message';
import { ConversationModel } from './models/Conversation';
import { Doc } from './formatResponse';

// ĐỘ THÂN THIẾT: một con số cho biết người xem hay tương tác với ai trong 30 ngày gần đây.
// Mỗi hành động cộng điểm cho NGƯỜI KIA:
//   • mình thả cảm xúc một bài của họ ............. +1
//   • mình bình luận vào bài của họ ............... +2
//   • họ thả cảm xúc bài của mình ................. +0,5
//   • họ bình luận vào bài của mình ............... +1
//   • mỗi tin nhắn mình gửi trong chat riêng với họ +0,2 (tối đa 4 điểm, để chat nhiều không lấn át hết)
// Điểm càng cao = càng thân. Được dùng ở:
//   - thứ tự story (stories.routes.ts), danh sách bạn bè / liên hệ (friends.routes.ts),
//   - bảng tin "Dành cho bạn" (recommend.ts) và Reels (reels.routes.ts): bài của bạn thân được cộng điểm.

export const CLOSENESS_POINTS = { iReacted: 1, iCommented: 2, theyReacted: 0.5, theyCommented: 1, message: 0.2, maxFromMessages: 4 };
export const CLOSENESS_WINDOW_DAYS = 30;
/** Từ mức điểm này trở lên được coi là "bạn thân" (cộng điểm tối đa trên bảng tin). */
export const CLOSE_FRIEND_POINTS = 10;

const DAY = 24 * 3_600_000;
const LIMIT = 500; // mỗi loại chỉ xét tối đa 500 bản ghi gần nhất để truy vấn luôn nhanh

/** Bảng điểm: id người dùng → điểm thân thiết. Ai không có trong bảng = 0 điểm. */
export type Closeness = Map<string, number>;

function addPoints(scores: Closeness, userId: string, points: number) {
  scores.set(userId, (scores.get(userId) || 0) + points);
}

/** Mức thân thiết quy về khoảng 0..1 (đạt CLOSE_FRIEND_POINTS điểm trở lên = 1). */
export function closenessLevel(scores: Closeness, userId: string) {
  const points = scores.get(userId) || 0;
  return Math.min(1, points / CLOSE_FRIEND_POINTS);
}

/** Tính bảng điểm thân thiết của một người với mọi người khác. */
export async function getCloseness(viewerId: string, now = Date.now()): Promise<Closeness> {
  const me = new mongoose.Types.ObjectId(viewerId);
  const since = new Date(now - CLOSENESS_WINDOW_DAYS * DAY);
  const scores: Closeness = new Map();

  // Lấy dữ liệu cùng lúc (4 truy vấn độc lập với nhau)
  const [reactedPosts, myComments, myPosts, privateChats] = await Promise.all([
    // bài gần đây của người khác mà mình đã thả cảm xúc
    PostModel.find({ author: { $ne: me }, 'reactions.userId': me, createdAt: { $gte: since } }).select('author').limit(LIMIT).lean(),
    // bình luận gần đây của mình
    CommentModel.find({ author: me, createdAt: { $gte: since } }).select('post').limit(LIMIT).lean(),
    // bài gần đây của mình (để xem ai đã tương tác)
    PostModel.find({ author: me, createdAt: { $gte: since } }).select('reactions').limit(LIMIT).lean(),
    // các cuộc trò chuyện riêng (1-1) của mình
    ConversationModel.find({ participants: me, isGroup: false }).select('participants').lean(),
  ]);

  // 1) Mình thả cảm xúc bài của họ
  for (const post of reactedPosts) addPoints(scores, String(post.author), CLOSENESS_POINTS.iReacted);

  // 2) Mình bình luận bài của họ: cần biết chủ của từng bài mình đã bình luận
  const commentedPosts = await PostModel.find({ _id: { $in: myComments.map((c: Doc) => c.post) } }).select('author').lean();
  const authorOfPost = new Map(commentedPosts.map((p: Doc) => [String(p._id), String(p.author)]));
  for (const comment of myComments) {
    const authorId = authorOfPost.get(String(comment.post));
    if (authorId && authorId !== viewerId) addPoints(scores, authorId, CLOSENESS_POINTS.iCommented);
  }

  // 3) Họ thả cảm xúc / bình luận bài của mình
  for (const post of myPosts) {
    for (const reaction of post.reactions) {
      const userId = String(reaction.userId);
      if (userId !== viewerId) addPoints(scores, userId, CLOSENESS_POINTS.theyReacted);
    }
  }
  const commentsOnMyPosts = await CommentModel.find({ post: { $in: myPosts.map((p: Doc) => p._id) }, author: { $ne: me }, createdAt: { $gte: since } })
    .select('author')
    .limit(LIMIT)
    .lean();
  for (const comment of commentsOnMyPosts) addPoints(scores, String(comment.author), CLOSENESS_POINTS.theyCommented);

  // 4) Tin nhắn mình gửi trong chat riêng: đếm số tin theo từng cuộc trò chuyện (một truy vấn gom nhóm)
  const sentCounts = await MessageModel.aggregate([
    { $match: { conversation: { $in: privateChats.map((c: Doc) => c._id) }, sender: me, createdAt: { $gte: since } } },
    { $group: { _id: '$conversation', count: { $sum: 1 } } },
  ]);
  const sentInChat = new Map(sentCounts.map((row: { _id: unknown; count: number }) => [String(row._id), row.count]));
  for (const chat of privateChats) {
    const otherId = chat.participants.map(String).find((id: string) => id !== viewerId);
    const sent = sentInChat.get(String(chat._id)) || 0;
    if (otherId && sent > 0) addPoints(scores, otherId, Math.min(CLOSENESS_POINTS.maxFromMessages, sent * CLOSENESS_POINTS.message));
  }

  return scores;
}
