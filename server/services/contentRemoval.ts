import { PostModel } from '../models/Post';
import { CommentModel } from '../models/Comment';
import { GroupModel } from '../models/Group';
import { GroupEventModel } from '../models/GroupEvent';
import { GroupMemberModel } from '../models/GroupMember';
import { GroupReportModel } from '../models/GroupReport';
import { PageModel } from '../models/Page';
import { PageFollowModel } from '../models/PageFollow';
import { PageReviewModel } from '../models/PageReview';
import { ConversationModel } from '../models/Conversation';
import { MessageModel } from '../models/Message';
import { ScheduledPostModel } from '../models/ScheduledPost';
import { Doc } from '../format';
import { decreaseCounter } from '../utils/atomicUpdates';

// Xoá nội dung KÈM mọi thứ phụ thuộc vào nó (vd xoá nhóm thì xoá cả bài viết, bình luận, thành viên của nhóm),
// để không còn dữ liệu thừa trong database. Dùng cho cả chủ sở hữu (route nhóm / trang) và quản trị hệ thống.

/** Xoá các bài viết khớp điều kiện cùng toàn bộ bình luận của chúng. */
async function removePostsWhere(filter: Record<string, unknown>) {
  const posts = await PostModel.find(filter).select('_id');
  const postIds = posts.map((post: Doc) => post._id);
  await CommentModel.deleteMany({ post: { $in: postIds } });
  await PostModel.deleteMany({ _id: { $in: postIds } });
}

/** Xoá các cuộc trò chuyện khớp điều kiện cùng toàn bộ tin nhắn của chúng (chat chung của nhóm, tin nhắn với trang). */
async function removeConversationsWhere(filter: Record<string, unknown>) {
  const conversations = await ConversationModel.find(filter).select('_id');
  const conversationIds = conversations.map((conversation: Doc) => conversation._id);
  await MessageModel.deleteMany({ conversation: { $in: conversationIds } });
  await ConversationModel.deleteMany({ _id: { $in: conversationIds } });
}

/** Xoá một nhóm: bài viết + bình luận, chat chung, sự kiện, báo cáo, thành viên. */
export async function removeGroup(group: Doc) {
  const ofThisGroup = { group: group._id };
  await removePostsWhere(ofThisGroup);
  await removeConversationsWhere(ofThisGroup);
  await Promise.all([
    GroupEventModel.deleteMany(ofThisGroup),
    GroupReportModel.deleteMany(ofThisGroup),
    GroupMemberModel.deleteMany(ofThisGroup),
    GroupModel.deleteOne({ _id: group._id }),
  ]);
}

/** Xoá một trang: bài viết + bình luận, bài hẹn giờ, tin nhắn với trang, sự kiện, lượt theo dõi, đánh giá. */
export async function removePage(page: Doc) {
  const ofThisPage = { page: page._id };
  await removePostsWhere(ofThisPage);
  await removeConversationsWhere(ofThisPage);
  await Promise.all([
    ScheduledPostModel.deleteMany(ofThisPage),
    GroupEventModel.deleteMany(ofThisPage),
    PageFollowModel.deleteMany(ofThisPage),
    PageReviewModel.deleteMany(ofThisPage),
    PageModel.deleteOne({ _id: page._id }),
  ]);
}

/**
 * Xoá một bình luận cùng các câu trả lời của nó, rồi cập nhật bài viết: giảm số bình luận, bỏ ghim nếu bình luận này đang được ghim.
 * Trả về số bình luận đã xoá (để giao diện trừ đúng con số đang hiện).
 */
export async function removeComment(comment: Doc): Promise<{ removedCount: number }> {
  // Bình luận có 3 cấp: xoá chính nó, các câu trả lời trực tiếp và các câu trả lời của những câu đó
  const replies = await CommentModel.find({ parent: comment._id }).select('_id');
  const parentIds = [comment._id, ...replies.map((reply: Doc) => reply._id)];
  const { deletedCount } = await CommentModel.deleteMany({ $or: [{ _id: comment._id }, { parent: { $in: parentIds } }] });
  await PostModel.updateOne({ _id: comment.post, pinnedComment: comment._id }, { $unset: { pinnedComment: 1 } });
  const decrease = decreaseCounter('commentsCount', deletedCount);
  await PostModel.updateOne({ _id: comment.post }, decrease, { updatePipeline: true });
  return { removedCount: deletedCount };
}
