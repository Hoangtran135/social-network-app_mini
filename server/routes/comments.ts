import { Router } from 'express';
import { CommentModel } from '../models/Comment';
import { PostModel } from '../models/Post';
import { createNotification } from '../services/createNotification';
import { requireAuth } from '../jwtAuth';
import { validate, createCommentSchema, updateCommentSchema, reactPostSchema } from '../validation';
import { commentToJson, getId, Doc } from '../format';
import { emitToUsers } from '../socketServer';
import { emitToAllowedViewers, getBlockedIds } from '../rules/privacyRules';
import { canViewPost, canInteractPost, emitToGroupMembers, getMemberIds, validTags, whoCanView } from '../rules/groupRules';
import { canManagePost } from '../rules/postManagers';
import { removeComment } from '../services/contentRemoval';
import { toggleCommentReaction } from '../utils/atomicUpdates';

// API bình luận (/api/comments): xem, thêm (hoặc trả lời), sửa, xoá, thả cảm xúc (like / love / haha / wow / sad / angry).
// Chỉ ai xem được bài viết mới được xem / bình luận / thích bình luận trong bài đó.

export const commentsRouter = Router();
commentsRouter.use(requireAuth);

const MAX_COMMENTS = 500;
const EXCERPT_LENGTH = 30; // số ký tự của bình luận được trích vào thông báo
const COMMENT_NOT_FOUND = 'Không tìm thấy bình luận.';
const EMPTY_COMMENT = 'Bình luận không được để trống.';

/** Lấy bình luận của MỘT bài (bắt buộc có ?postId=), cũ nhất trước. Không trả bình luận của người có quan hệ chặn với mình. */
commentsRouter.get('/', async (req, res) => {
  const { postId } = req.query;
  if (typeof postId !== 'string') return res.status(400).json({ error: 'Thiếu postId.' });
  const post = await PostModel.findById(postId).select('author privacy group groupStatus');
  if (!post) return res.json({ comments: [] });
  if (!(await canViewPost(post, req.userId))) return res.status(403).json({ error: 'Bạn không có quyền xem bình luận của bài viết này.' });

  const blockedIds = await getBlockedIds(req.userId);
  const comments = await CommentModel.find({ post: postId, author: { $nin: [...blockedIds] } })
    .sort({ createdAt: 1 })
    .limit(MAX_COMMENTS)
    .populate('author');
  res.json({ comments: comments.map(commentToJson) });
});

/** Câu thông báo gửi cho chủ bài, kèm vài chữ đầu của bình luận. */
function commentNotice(content: string) {
  if (!content) return 'đã bình luận một ảnh về bài viết của bạn.';
  const excerpt = content.length > EXCERPT_LENGTH ? `${content.slice(0, EXCERPT_LENGTH)}...` : content;
  return `đã bình luận về bài viết của bạn: "${excerpt}"`;
}

/**
 * Tìm bình luận mà câu trả lời sẽ nằm dưới. Bình luận có tối đa 3 cấp (gốc → trả lời → trả lời của trả lời):
 * trả lời một bình luận cấp 3 thì câu mới vẫn nằm ở cấp 3, xếp dưới cùng bình luận cấp 2 với nó.
 * Trả về null nếu bình luận được trả lời không thuộc bài viết này.
 */
async function findReplyParentId(parentId: string, postId: string): Promise<string | null> {
  const parent = await CommentModel.findById(parentId).select('post parent');
  if (!parent || getId(parent.post) !== postId) return null;
  if (!parent.parent) return parentId; // trả lời bình luận gốc → cấp 2

  const grandParent = await CommentModel.findById(parent.parent).select('parent');
  const parentIsLevel3 = !!grandParent?.parent;
  if (parentIsLevel3) return getId(parent.parent);
  return parentId; // trả lời bình luận cấp 2 → cấp 3
}

/** Những người gắn thẻ được: phải xem được bài; bài trong nhóm thì phải là thành viên (người ngoài không được nhận nội dung bình luận). */
async function allowedTags(post: Doc, userIds: string[], me: string) {
  const tagged = await whoCanView(post, await validTags(userIds, me));
  if (!post.group) return tagged;
  const memberIds = await getMemberIds(getId(post.group));
  return tagged.filter((id) => memberIds.includes(id));
}

/** Thêm bình luận, hoặc trả lời một bình luận (có parentId). */
commentsRouter.post('/', validate(createCommentSchema), async (req, res) => {
  const me = req.userId;
  const { postId, content, image, parentId, taggedUserIds = [] } = req.body;
  const post = await PostModel.findById(postId);
  if (!post || !(await canInteractPost(post, me))) return res.status(404).json({ error: 'Không tìm thấy bài viết.' });
  if (post.commentsDisabled) return res.status(403).json({ error: 'Chủ bài viết đã tắt bình luận.' });

  const replyParentId = parentId ? await findReplyParentId(parentId, postId) : undefined; // undefined = đây là bình luận gốc
  if (replyParentId === null) return res.status(400).json({ error: 'Bình luận được trả lời không thuộc bài viết này.' });
  if (!content && !image) return res.status(400).json({ error: EMPTY_COMMENT });

  const taggedIds = await allowedTags(post, taggedUserIds, me);
  const comment = await CommentModel.create({ post: postId, author: me, content, image, parent: replyParentId, taggedUsers: taggedIds });
  await comment.populate(['author', 'taggedUsers']);
  await PostModel.updateOne({ _id: post._id }, { $inc: { commentsCount: 1 } }); // $inc: nhiều người bình luận cùng lúc vẫn đếm đúng

  // Báo cho chủ bài và những người được gắn thẻ
  const authorId = getId(post.author);
  const notify = (userId: string, type: 'comment' | 'system', text: string) =>
    createNotification({ user: userId, actor: me, type, content: text, commentId: comment.id, targetId: postId, targetType: 'post' });
  if (authorId !== me) await notify(authorId, 'comment', commentNotice(content));
  const taggedOthers = taggedIds.filter((id) => id !== authorId); // chủ bài đã nhận thông báo ở trên
  await Promise.all(taggedOthers.map((id) => notify(id, 'system', 'đã gắn thẻ bạn trong một bình luận.')));

  const json = commentToJson(comment);
  const receivers = authorId === me ? taggedIds : [authorId, ...taggedOthers];
  emitToUsers(receivers, 'comment:new', { postId, comment: json });
  res.json({ comment: json });
});

/** Xoá bình luận. Các câu trả lời bên dưới (cả cấp 2 và cấp 3) cũng bị xoá theo. */
commentsRouter.delete('/:id', async (req, res) => {
  const me = req.userId;
  const comment = await CommentModel.findById(req.params.id);
  if (!comment) return res.status(404).json({ error: COMMENT_NOT_FOUND });
  const post = await PostModel.findById(comment.post);
  const isAuthor = getId(comment.author) === me;
  const isManager = post ? await canManagePost(post, me) : false; // người quản lý bài được xoá bình luận của người khác
  if (!isAuthor && !isManager) return res.status(403).json({ error: 'Bạn không có quyền xoá bình luận này.' });

  if (!isAuthor) {
    await createNotification({
      user: getId(comment.author),
      actor: me,
      type: 'system',
      content: 'đã xoá bình luận của bạn trong một bài viết.',
      targetId: post.id,
      targetType: 'post',
    });
  }
  const { removedCount } = await removeComment(comment);
  res.json({ ok: true, removedCount });

  if (!post) return;
  const payload = { postId: post.id, commentId: comment.id, removedCount };
  if (post.group) emitToGroupMembers(getId(post.group), 'comment:delete', payload, { exclude: me });
  else emitToAllowedViewers(post.privacy, getId(post.author), 'comment:delete', payload, me);
});

/** Báo bình luận vừa thay đổi cho những người liên quan (mỗi người một lần, trừ người vừa thay đổi) để họ thấy ngay. */
function broadcastCommentUpdate(comment: Doc, userIds: string[], actorId: string) {
  const receivers = new Set(userIds);
  receivers.delete(actorId);
  emitToUsers([...receivers], 'comment:update', { postId: getId(comment.post), comment: commentToJson(comment) });
}

/** Sửa nội dung bình luận (chỉ tác giả). Bình luận có ảnh thì được để trống chữ. */
commentsRouter.patch('/:id', validate(updateCommentSchema), async (req, res) => {
  const { content } = req.body;
  const comment = await CommentModel.findById(req.params.id);
  if (!comment) return res.status(404).json({ error: COMMENT_NOT_FOUND });
  if (getId(comment.author) !== req.userId) return res.status(403).json({ error: 'Bạn không có quyền sửa bình luận này.' });
  if (!content && !comment.image) return res.status(400).json({ error: EMPTY_COMMENT });

  comment.content = content;
  comment.editedAt = new Date();
  await comment.save();
  await comment.populate(['author', 'taggedUsers']);
  res.json({ comment: commentToJson(comment) });

  const post = await PostModel.findById(comment.post).select('author');
  const postAuthorId = post ? [getId(post.author)] : [];
  broadcastCommentUpdate(comment, [...postAuthorId, ...comment.taggedUsers.map(getId)], req.userId);
});

/** Thả cảm xúc lên bình luận: chưa có thì thêm, khác loại thì đổi, bấm lại đúng loại cũ thì bỏ. */
commentsRouter.post('/:id/react', validate(reactPostSchema), async (req, res) => {
  const me = req.userId;
  const comment = await CommentModel.findById(req.params.id);
  if (!comment) return res.status(404).json({ error: COMMENT_NOT_FOUND });
  const post = await PostModel.findById(comment.post).select('author privacy group groupStatus');
  if (post && !(await canInteractPost(post, me))) {
    return res.status(403).json({ error: 'Bạn không có quyền tương tác với bình luận này.' });
  }

  await CommentModel.updateOne({ _id: comment._id }, toggleCommentReaction(me, req.body.type), { updatePipeline: true });
  const updated = await CommentModel.findById(comment._id).populate('author');
  res.json({ comment: commentToJson(updated) });

  const postAuthorId = post ? [getId(post.author)] : [];
  broadcastCommentUpdate(updated, [getId(updated.author), ...postAuthorId], me);
});
