import { Router } from 'express';
import { PostModel } from '../../models/Post';
import { SignalModel } from '../../models/Signal';
import { createNotification } from '../../services/createNotification';
import { validate, reactPostSchema, sharePostSchema, voteSchema } from '../../validation';
import { postToJson, getId, Doc } from '../../format';
import { canInteractPost } from '../../rules/groupRules';
import { extractHashtags } from '../../utils/hashtags';
import { recordSignal } from '../../recommend/signals';
import { replaceVotes, togglePostReaction } from '../../utils/atomicUpdates';
import { emitPostToViewers, findPostIfVisible, GROUP_POST_ERROR, POPULATE, POST_NOT_FOUND } from './helpers';

// Người xem tương tác với bài: thả cảm xúc, bình chọn, lưu, ẩn, chia sẻ.

export const postInteractRouter = Router();

/** Tên tiếng Việt + biểu tượng của 6 loại cảm xúc, để thông báo đọc tự nhiên (giống chữ trên nút ở giao diện). */
const REACTION_NAMES: Record<string, string> = {
  like: '👍 Thích',
  love: '❤️ Yêu thích',
  haha: '😄 Haha',
  wow: '😮 Wow',
  sad: '😢 Buồn',
  angry: '😡 Phẫn nộ',
};

/** Thả cảm xúc: chưa có thì thêm, khác loại thì đổi, bấm lại đúng loại cũ thì bỏ. */
postInteractRouter.post('/:id/react', validate(reactPostSchema), async (req, res) => {
  const me = req.userId;
  const { type } = req.body;
  const post = await findPostIfVisible(req.params.id, me);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  if (post.group && !(await canInteractPost(post, me, true))) {
    return res.status(403).json({ error: 'Bạn cần tham gia nhóm để tương tác với bài viết này.' });
  }

  // returnDocument: 'before' → nhận lại bài TRƯỚC khi cập nhật, để biết mình vừa thả lần đầu hay chỉ đổi loại
  const oldPost = await PostModel.findOneAndUpdate({ _id: post._id }, togglePostReaction(me, type), {
    updatePipeline: true,
    returnDocument: 'before',
  });
  const hadReaction = (oldPost?.reactions || []).some((reaction: Doc) => getId(reaction.userId) === me);
  const authorId = getId(post.author);
  if (!hadReaction && authorId !== me) {
    const content = `đã thả cảm xúc ${REACTION_NAMES[type]} về bài viết của bạn`;
    await createNotification({ user: authorId, actor: me, type: 'like', content, targetId: post.id, targetType: 'post' });
  }

  const updated = await PostModel.findById(post._id).populate(POPULATE);
  // Ghi vào sở thích: thả lần đầu → thêm hành vi "react" (giảm dần theo thời gian); bỏ cảm xúc → xoá hành vi đó
  const stillReacted = updated.reactions.some((reaction: Doc) => getId(reaction.userId) === me);
  if (!hadReaction) await recordSignal(me, post, 'react');
  if (hadReaction && !stillReacted) await SignalModel.deleteMany({ user: me, post: post._id, type: 'react' });

  res.json({ post: postToJson(updated, me) });
  emitPostToViewers(updated, 'post:update');
});

/** Bình chọn thăm dò. options = vị trí các lựa chọn (vd [0, 2]); mảng rỗng = rút phiếu. Bình chọn lại thì thay phiếu cũ. */
postInteractRouter.post('/:id/vote', validate(voteSchema), async (req, res) => {
  const me = req.userId;
  const post = await findPostIfVisible(req.params.id, me);
  const poll = post?.poll;
  if (!poll?.options?.length) return res.status(404).json({ error: 'Không tìm thấy thăm dò ý kiến.' });
  if (post.group && !(await canInteractPost(post, me, true))) return res.status(403).json({ error: 'Bạn cần tham gia nhóm để bình chọn.' });
  if (poll.endsAt && new Date(poll.endsAt) < new Date()) return res.status(400).json({ error: 'Thăm dò ý kiến đã kết thúc.' });

  const picks: number[] = [...new Set<number>(req.body.options)]; // Set: bỏ lựa chọn bị gửi trùng
  if (picks.some((index) => index >= poll.options.length)) return res.status(400).json({ error: 'Lựa chọn không hợp lệ.' });
  if (!poll.multiple && picks.length > 1) return res.status(400).json({ error: 'Thăm dò này chỉ được chọn một lựa chọn.' });

  await PostModel.updateOne({ _id: post._id }, replaceVotes(me, picks), { updatePipeline: true });
  const updated = await PostModel.findById(post._id).populate(POPULATE);
  res.json({ post: postToJson(updated, me) });
  emitPostToViewers(updated, 'post:update'); // mọi người đang xem thấy số phiếu nhảy ngay
});

/** Lưu bài; bấm lần nữa thì bỏ lưu. */
postInteractRouter.post('/:id/save', async (req, res) => {
  const me = req.userId;
  const post = await findPostIfVisible(req.params.id, me);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  if (post.group) return res.status(400).json({ error: GROUP_POST_ERROR });

  const alreadySaved = post.savedBy.some((user: Doc) => getId(user) === me);
  if (alreadySaved) {
    await PostModel.updateOne({ _id: post._id }, { $pull: { savedBy: me } });
  } else {
    await PostModel.updateOne({ _id: post._id }, { $addToSet: { savedBy: me } });
    await recordSignal(me, post, 'save');
  }
  const updated = await PostModel.findById(post._id).populate(POPULATE);
  res.json({ post: postToJson(updated, me) });
});

/** Ẩn bài khỏi bảng tin của mình ("không quan tâm"). Không ảnh hưởng người khác. */
postInteractRouter.post('/:id/hide', async (req, res) => {
  const post = await findPostIfVisible(req.params.id, req.userId);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  await PostModel.updateOne({ _id: post._id }, { $addToSet: { hiddenBy: req.userId } });
  await recordSignal(req.userId, post, 'hide'); // lần sau gợi ý ít bài cùng chủ đề hơn
  res.json({ ok: true });
});

/** Hiện lại bài đã ẩn (hoàn tác). */
postInteractRouter.delete('/:id/hide', async (req, res) => {
  const post = await PostModel.findById(req.params.id);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  await PostModel.updateOne({ _id: post._id }, { $pull: { hiddenBy: req.userId } });
  res.json({ ok: true });
});

/** Nội dung bài chia sẻ = lời nhắn của người chia sẻ (nếu có) + trích bài gốc. */
function sharedPostText(original: Doc, message?: string) {
  const sourceName = original.page ? original.page.name : original.author.name; // bài của Trang: trích tên Trang, không lộ ai đã đăng
  const quote = `[Chia sẻ từ @${sourceName}]:\n${original.content}`;
  return message ? `${message}\n\n${quote}` : quote;
}

/** Chia sẻ bài viết về trang cá nhân của mình: tạo một bài mới trích lại bài gốc. */
postInteractRouter.post('/:id/share', validate(sharePostSchema), async (req, res) => {
  const me = req.userId;
  const original = await findPostIfVisible(req.params.id, me);
  if (!original) return res.status(404).json({ error: POST_NOT_FOUND });
  if (original.group) return res.status(400).json({ error: GROUP_POST_ERROR });
  if (original.kind === 'reel') return res.status(400).json({ error: 'Không thể chia sẻ Reel lên trang cá nhân.' });

  await PostModel.updateOne({ _id: original._id }, { $inc: { sharesCount: 1 } });
  original.sharesCount = (original.sharesCount || 0) + 1; // để bản gửi cho người đang xem có số mới
  await recordSignal(me, original, 'share');

  const content = sharedPostText(original, req.body.message);
  const shared = await PostModel.create({
    author: me,
    content,
    images: original.images,
    video: original.video,
    // Không làm rộng quyền xem: bài gốc chỉ cho bạn bè thì bài chia sẻ cũng chỉ bạn bè của người chia sẻ xem được
    privacy: original.privacy === 'public' ? 'public' : 'friends',
    hashtags: extractHashtags(content),
    topics: original.topics,
  });
  await shared.populate(POPULATE);
  res.json({ post: postToJson(shared, me) });
  emitPostToViewers(shared, 'post:new');
  emitPostToViewers(original, 'post:update');
});
