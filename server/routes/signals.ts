import { Router } from 'express';
import { PostModel } from '../models/Post';
import { SignalModel, SignalType } from '../models/Signal';
import { requireAuth } from '../jwtAuth';
import { validate, signalsSchema } from '../validation';
import { getId, Doc } from '../format';

// API hành vi (/api/signals): trình duyệt gửi THEO LÔ những gì người dùng làm với các bài trong bảng tin:
//   view = bài nằm trong màn hình từ 1 giây · dwell = dừng lại đọc từ 3 giây (kèm thời lượng ms)
//   click = mở bình luận · not_interested = "không quan tâm" (đồng thời ẩn bài khỏi bảng tin của người đó)
// Dùng để tính hồ sơ sở thích (server/recommend/profile.ts).

export const signalsRouter = Router();
signalsRouter.use(requireAuth);

interface SignalEvent {
  postId: string;
  type: SignalType;
  ms?: number;
}

signalsRouter.post('/', validate(signalsSchema), async (req, res) => {
  const me = req.userId;
  const events: SignalEvent[] = req.body.events;
  const posts = await PostModel.find({ _id: { $in: events.map((event) => event.postId) } }).select('author topics');
  const postById = new Map<string, Doc>(posts.map((post: Doc) => [getId(post), post]));

  const signals: object[] = [];
  const postsToHide: string[] = [];
  for (const { postId, type, ms } of events) {
    const post = postById.get(postId);
    if (!post) continue; // bài không còn tồn tại
    if (type === 'not_interested') postsToHide.push(postId);
    if (getId(post.author) === me) continue; // bài của chính mình không nói lên sở thích
    const readingTime = type === 'dwell' ? ms : undefined;
    signals.push({ user: me, post: post._id, author: post.author, type, ms: readingTime, topics: post.topics });
  }
  await SignalModel.insertMany(signals);
  await PostModel.updateMany({ _id: { $in: postsToHide } }, { $addToSet: { hiddenBy: me } });
  res.json({ ok: true, recorded: signals.length });
});
