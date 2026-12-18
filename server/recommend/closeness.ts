import mongoose from 'mongoose';
import { PostModel } from '../models/Post';
import { CommentModel } from '../models/Comment';
import { MessageModel } from '../models/Message';
import { ConversationModel } from '../models/Conversation';
import { Doc } from '../format';
import { addTo, toCountMap } from '../utils/counting';

// ĐỘ THÂN THIẾT: một con số cho biết người xem hay tương tác với ai trong 30 ngày gần đây.
// Mỗi hành động cộng điểm cho NGƯỜI KIA:
//   • mình thả cảm xúc một bài của họ ............. +1
//   • mình bình luận vào bài của họ ............... +2
//   • họ thả cảm xúc bài của mình ................. +0,5
//   • họ bình luận vào bài của mình ............... +1
//   • mỗi tin nhắn mình gửi trong chat riêng với họ +0,2 (tối đa 4 điểm, để chat nhiều không lấn át hết)
// Điểm càng cao = càng thân. Dùng để xếp: story, danh sách bạn bè / người liên hệ, bảng tin "Dành cho bạn" và Reels.

const CLOSENESS_POINTS = {
  iReacted: 1,
  iCommented: 2,
  theyReacted: 0.5,
  theyCommented: 1,
  message: 0.2,
  maxFromMessages: 4,
};
const CLOSENESS_WINDOW_DAYS = 30;
/** Từ mức điểm này trở lên được coi là "bạn thân" (cộng điểm tối đa trên bảng tin). */
export const CLOSE_FRIEND_POINTS = 10;

const DAY_MS = 24 * 3_600_000;
const LIMIT = 500; // mỗi loại chỉ xét tối đa 500 bản ghi để truy vấn luôn nhanh

/** Bảng điểm: id người dùng → điểm thân thiết. Ai không có trong bảng = 0 điểm. */
export type Closeness = Map<string, number>;

/** Đổi điểm thân thiết về khoảng 0..1 (đạt CLOSE_FRIEND_POINTS điểm trở lên = 1). */
export function closenessLevel(scores: Closeness, userId: string) {
  const points = scores.get(userId) ?? 0;
  return Math.min(1, points / CLOSE_FRIEND_POINTS);
}

/** Điểm từ việc MÌNH thả cảm xúc và bình luận bài của người khác. */
async function addMyInteractions(scores: Closeness, me: mongoose.Types.ObjectId, since: Date) {
  const [reactedPosts, myComments] = await Promise.all([
    PostModel.find({ author: { $ne: me }, 'reactions.userId': me, createdAt: { $gte: since } }).select('author').limit(LIMIT).lean(),
    CommentModel.find({ author: me, createdAt: { $gte: since } }).select('post').limit(LIMIT).lean(),
  ]);
  for (const post of reactedPosts) addTo(scores, String(post.author), CLOSENESS_POINTS.iReacted);

  // Bình luận chỉ lưu id bài viết → phải tìm tác giả của từng bài
  const commentedPostIds = myComments.map((comment: Doc) => comment.post);
  const commentedPosts = await PostModel.find({ _id: { $in: commentedPostIds } }).select('author').lean();
  const authorOfPost = new Map(commentedPosts.map((post: Doc) => [String(post._id), String(post.author)]));
  for (const comment of myComments) {
    const authorId = authorOfPost.get(String(comment.post));
    if (authorId && authorId !== String(me)) addTo(scores, authorId, CLOSENESS_POINTS.iCommented);
  }
}

/** Điểm từ việc HỌ thả cảm xúc và bình luận bài của mình. */
async function addTheirInteractions(scores: Closeness, me: mongoose.Types.ObjectId, since: Date) {
  const myPosts = await PostModel.find({ author: me, createdAt: { $gte: since } }).select('reactions').limit(LIMIT).lean();
  for (const post of myPosts) {
    for (const reaction of post.reactions) {
      const userId = String(reaction.userId);
      if (userId !== String(me)) addTo(scores, userId, CLOSENESS_POINTS.theyReacted);
    }
  }

  const myPostIds = myPosts.map((post: Doc) => post._id);
  const comments = await CommentModel.find({ post: { $in: myPostIds }, author: { $ne: me }, createdAt: { $gte: since } })
    .select('author')
    .limit(LIMIT)
    .lean();
  for (const comment of comments) addTo(scores, String(comment.author), CLOSENESS_POINTS.theyCommented);
}

/** Điểm từ tin nhắn mình gửi trong các cuộc trò chuyện riêng. */
async function addMessages(scores: Closeness, me: mongoose.Types.ObjectId, since: Date) {
  const privateChats = await ConversationModel.find({ participants: me, isGroup: false }).select('participants').lean();
  const chatIds = privateChats.map((chat: Doc) => chat._id);
  const rows = await MessageModel.aggregate([
    { $match: { conversation: { $in: chatIds }, sender: me, createdAt: { $gte: since } } },
    { $group: { _id: '$conversation', count: { $sum: 1 } } },
  ]);
  const sentInChat = toCountMap(rows);

  for (const chat of privateChats) {
    const otherId = chat.participants.map(String).find((id: string) => id !== String(me));
    const sent = sentInChat.get(String(chat._id)) ?? 0;
    if (!otherId || sent === 0) continue;
    addTo(scores, otherId, Math.min(CLOSENESS_POINTS.maxFromMessages, sent * CLOSENESS_POINTS.message));
  }
}

/** Tính bảng điểm thân thiết của một người với mọi người khác. */
export async function getCloseness(viewerId: string, now = Date.now()): Promise<Closeness> {
  const me = new mongoose.Types.ObjectId(viewerId);
  const since = new Date(now - CLOSENESS_WINDOW_DAYS * DAY_MS);
  const scores: Closeness = new Map();
  // Ba phần không phụ thuộc nhau nên chạy cùng lúc, cùng cộng vào một bảng điểm
  await Promise.all([addMyInteractions(scores, me, since), addTheirInteractions(scores, me, since), addMessages(scores, me, since)]);
  return scores;
}
