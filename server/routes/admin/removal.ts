import { PostModel } from '../../models/Post';
import { CommentModel } from '../../models/Comment';
import { GroupModel } from '../../models/Group';
import { GroupReportModel } from '../../models/GroupReport';
import { PageModel } from '../../models/Page';
import { removeComment, removeGroup, removePage } from '../../services/contentRemoval';
import { emitToAllowedViewers } from '../../rules/privacyRules';
import { emitToGroupMembers } from '../../rules/groupRules';
import { createNotification } from '../../services/createNotification';
import { Doc, getId } from '../../format';

// Gỡ một nội dung vi phạm khỏi hệ thống (bài viết / reel, bình luận, nhóm, trang) và báo cho chủ nội dung.

export type RemovableType = 'post' | 'comment' | 'group' | 'page';

/** Kết quả sau khi gỡ: chủ nội dung là ai, và gọi nội dung đó là gì trong câu thông báo. */
interface Removed {
  ownerId: string;
  label: string;
}

async function removePost(post: Doc): Promise<Removed> {
  await Promise.all([
    CommentModel.deleteMany({ post: post._id }),
    GroupReportModel.deleteMany({ post: post._id }),
    post.deleteOne(),
  ]);
  // Gỡ bài khỏi màn hình của mọi người đang thấy nó (tham số cuối '' = không loại trừ ai, cả tác giả cũng nhận)
  const authorId = getId(post.author);
  const payload = { postId: post.id };
  if (post.group) {
    await emitToGroupMembers(getId(post.group), 'post:delete', payload, { adminsOnly: post.groupStatus === 'pending' });
  } else {
    await emitToAllowedViewers(post.privacy, authorId, 'post:delete', payload, '');
  }
  return { ownerId: authorId, label: post.kind === 'reel' ? 'Reel' : 'Bài viết' };
}

async function removeCommentOfPost(comment: Doc): Promise<Removed> {
  const { removedCount } = await removeComment(comment);
  const post = await PostModel.findById(comment.post).select('privacy author group');
  if (post) {
    const payload = { postId: post.id, commentId: comment.id, removedCount };
    if (post.group) await emitToGroupMembers(getId(post.group), 'comment:delete', payload);
    else await emitToAllowedViewers(post.privacy, getId(post.author), 'comment:delete', payload, '');
  }
  return { ownerId: getId(comment.author), label: 'Bình luận' };
}

/** Tìm và gỡ nội dung theo loại. Không tìm thấy → null. */
async function findAndRemove(type: RemovableType, id: string): Promise<Removed | null> {
  switch (type) {
    case 'post': {
      const post = await PostModel.findById(id);
      return post && removePost(post);
    }
    case 'comment': {
      const comment = await CommentModel.findById(id);
      return comment && removeCommentOfPost(comment);
    }
    case 'group': {
      const group = await GroupModel.findById(id);
      if (!group) return null;
      await removeGroup(group);
      return { ownerId: getId(group.owner), label: 'Nhóm' };
    }
    case 'page': {
      const page = await PageModel.findById(id);
      if (!page) return null;
      await removePage(page);
      return { ownerId: getId(page.owner), label: 'Trang' };
    }
  }
}

/** Gỡ nội dung rồi báo cho chủ của nó. Trả về null nếu không tìm thấy nội dung. */
export async function removeTarget(type: RemovableType, id: string, adminId: string): Promise<Removed | null> {
  const removed = await findAndRemove(type, id);
  if (!removed) return null;
  await createNotification({
    user: removed.ownerId,
    actor: adminId,
    type: 'system',
    content: `${removed.label} của bạn đã bị quản trị viên gỡ do vi phạm quy định cộng đồng.`,
    targetType: 'system',
  });
  return removed;
}
