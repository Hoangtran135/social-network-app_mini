import { Router } from 'express';
import { PostModel } from '../models/Post';
import { SignalModel, SIGNAL_TYPES } from '../models/Signal';
import { requireAuth } from '../jwtAuth';
import { validate, signalsSchema } from '../validation';
import { getId, Doc } from '../formatResponse';

// API tín hiệu hành vi (/api/signals): trình duyệt gửi THEO LÔ những gì người dùng làm với các bài trong bảng tin
// (bài nằm trong màn hình ≥ 1 giây = view; dừng lại ≥ 3 giây = dwell kèm thời lượng; mở bình luận = click; "không quan tâm" = not_interested).
// Server tự bỏ qua bài không tồn tại và bài của chính mình. "Không quan tâm" đồng thời ẩn bài khỏi bảng tin của người đó.

export const signalsRouter = Router();
signalsRouter.use(requireAuth);

signalsRouter.post('/', validate(signalsSchema), async (req, res) => {
  const me = req.userId;
  const events: { postId: string; type: (typeof SIGNAL_TYPES)[number]; ms?: number }[] = req.body.events;
  const posts = await PostModel.find({ _id: { $in: [...new Set(events.map((e) => e.postId))] } }).select('author topics');
  const byId = new Map<string, Doc>(posts.map((p: Doc) => [getId(p), p]));

  const docs = events.flatMap((e) => {
    const post = byId.get(e.postId);
    return post && getId(post.author) !== me ? [{ user: me, post: post._id, author: post.author, type: e.type, ms: e.type === 'dwell' ? e.ms : undefined, topics: post.topics }] : [];
  });
  if (docs.length) await SignalModel.insertMany(docs);

  const hiding = events.filter((e) => e.type === 'not_interested' && byId.has(e.postId)).map((e) => e.postId);
  if (hiding.length) await PostModel.updateMany({ _id: { $in: hiding } }, { $addToSet: { hiddenBy: me } });
  res.json({ ok: true, recorded: docs.length });
});
