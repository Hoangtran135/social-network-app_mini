import { Router } from 'express';
import { PostModel } from '../../models/Post';
import { GroupModel } from '../../models/Group';
import { validate, updatePostSchema } from '../../validation';
import { postToJson, getId, Doc } from '../../format';
import { emitToGroupMembers, getMembership, isActiveMember } from '../../rules/groupRules';
import { extractHashtags } from '../../utils/hashtags';
import { topicsFor } from '../../utils/topics';
import { notifyAdmins } from '../groups/helpers';
import { EMPTY_POST, emitPostToViewers, isEmptyPost, POPULATE, POST_NOT_FOUND } from './helpers';

// Sửa bài viết. Phần khó nhất là bài trong NHÓM CÓ DUYỆT BÀI: thành viên thường sửa một bài đã duyệt thì bài phải quay lại "chờ duyệt"
// (nếu không, kẻ xấu đăng bài lành để được duyệt rồi đổi sang nội dung vi phạm).

export const postEditRouter = Router();

const MAX_HISTORY = 20; // số phiên bản cũ giữ lại

/** Bản sửa có đổi chữ, ảnh hoặc video của bài không. Trường nào không gửi lên (undefined) nghĩa là giữ nguyên. */
function changesContent(post: Doc, body: Doc) {
  const textChanged = body.content !== undefined && body.content !== post.content;
  const imagesChanged = body.images !== undefined && JSON.stringify(body.images) !== JSON.stringify([...post.images]);
  const videoChanged = body.video !== undefined && body.video !== (post.video ?? ''); // '' = gỡ video
  return textChanged || imagesChanged || videoChanged;
}

/** Bài trong nhóm: tác giả phải còn là thành viên. Trả về lỗi, hoặc nhóm kèm việc có phải duyệt lại không. */
async function checkGroupPostEdit(post: Doc, userId: string, body: Doc) {
  const membership = await getMembership(getId(post.group), userId);
  if (!isActiveMember(membership)) {
    return { error: 'Bạn không còn là thành viên của nhóm này nên không thể sửa bài viết.', group: null, needsApproval: false };
  }
  const group = await GroupModel.findById(post.group);
  const isNormalMember = membership?.role === 'member';
  const wasApproved = post.groupStatus === 'approved';
  const needsApproval = !!group?.postApproval && isNormalMember && wasApproved && changesContent(post, body);
  return { error: null, group, needsApproval };
}

/** Chữ của bài thay đổi: cất phiên bản cũ vào lịch sử, tính lại hashtag và chủ đề theo nội dung mới. */
function applyNewContent(post: Doc, content: string, chosenTopics?: string[]) {
  const oldVersion = { content: post.content, editedAt: new Date() };
  post.editHistory = [...(post.editHistory || []), oldVersion].slice(-MAX_HISTORY);
  post.hashtags = extractHashtags(content);
  post.topics = topicsFor(content, chosenTopics);
}

/** Bài vừa quay lại "chờ duyệt": thành viên khác không được thấy bài nữa, chỉ quản trị viên được báo và thấy bản chờ duyệt. */
async function announceReapproval(post: Doc, group: Doc, authorId: string) {
  const groupId = getId(post.group);
  const message = `đã sửa một bài viết đã duyệt trong nhóm "${group.name}", bài đang chờ duyệt lại.`;
  await notifyAdmins(group, authorId, message, 'pending-posts');
  await emitToGroupMembers(groupId, 'post:delete', { postId: post.id }, { exclude: authorId });
  const forAdmins = { exclude: authorId, adminsOnly: true, hideFromBlockedBy: authorId };
  await emitToGroupMembers(groupId, 'post:new', { post: postToJson(post) }, forAdmins);
}

/** Sửa bài viết (chỉ tác giả). Chỉ gửi lên những trường cần đổi. */
postEditRouter.patch('/:id', validate(updatePostSchema), async (req, res) => {
  const me = req.userId;
  const post = await PostModel.findById(req.params.id);
  if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
  if (getId(post.author) !== me) return res.status(403).json({ error: 'Bạn không có quyền sửa bài viết này.' });

  const changes = { ...req.body };
  // Ai xem được bài trong nhóm và bài của Trang là do hệ thống quyết định, tác giả không đổi được
  if (post.group || post.page) delete changes.privacy;
  // Không chọn chủ đề nào → giữ chủ đề đang có
  if (!changes.topics?.length) delete changes.topics;

  let groupToReapprove: Doc = null; // khác null = bài phải quay lại chờ duyệt trong nhóm này
  if (post.group) {
    const { error, group, needsApproval } = await checkGroupPostEdit(post, me, changes);
    if (error) return res.status(403).json({ error });
    if (needsApproval) groupToReapprove = group;
  }

  const textChanged = changes.content !== undefined && changes.content !== post.content;
  if (textChanged) applyNewContent(post, changes.content, changes.topics);
  Object.assign(post, changes, { editedAt: new Date() });
  if (isEmptyPost(post)) return res.status(400).json({ error: EMPTY_POST });
  if (groupToReapprove) post.groupStatus = 'pending';
  await post.save();
  await post.populate(POPULATE);
  res.json({ post: postToJson(post, me) });

  if (groupToReapprove) await announceReapproval(post, groupToReapprove, me);
  else emitPostToViewers(post, 'post:update');
});
