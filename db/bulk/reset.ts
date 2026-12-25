// Xoá TOÀN BỘ dữ liệu do seedBulk (và seedExtras) tạo ra (chạy: npm run db:seed-bulk -- --reset). Không đụng dữ liệu khác.
import { UserModel } from '../../server/models/User';
import { PostModel } from '../../server/models/Post';
import { CommentModel } from '../../server/models/Comment';
import { FriendshipModel } from '../../server/models/Friendship';
import { FollowModel } from '../../server/models/Follow';
import { GroupModel } from '../../server/models/Group';
import { GroupMemberModel } from '../../server/models/GroupMember';
import { PageModel } from '../../server/models/Page';
import { PageFollowModel } from '../../server/models/PageFollow';
import { PageReviewModel } from '../../server/models/PageReview';
import { StoryModel } from '../../server/models/Story';
import { GroupEventModel } from '../../server/models/GroupEvent';
import { ScheduledPostModel } from '../../server/models/ScheduledPost';
import { ConversationModel } from '../../server/models/Conversation';
import { MessageModel } from '../../server/models/Message';
import { NotificationModel } from '../../server/models/Notification';
import { EMAIL_PATTERN, log } from './helpers';

/** Một model mongoose bất kỳ (chỉ cần có hàm deleteMany). */
type DeletableModel = { deleteMany: (filter: object) => PromiseLike<{ deletedCount: number }> };

/** Lấy danh sách _id từ kết quả truy vấn. */
function idsOf(docs: { _id: unknown }[]) {
  return docs.map((doc) => doc._id);
}

export async function resetBulk() {
  // 1. Tìm mọi thứ thuộc về tài khoản bulk: chính các tài khoản, nhóm / trang họ làm chủ, bài họ đăng hoặc nằm trong nhóm / trang đó
  const userIds = idsOf(await UserModel.find({ email: EMAIL_PATTERN }).select('_id'));
  if (userIds.length === 0) {
    log('Không có dữ liệu bulk để xoá.');
    return;
  }
  const groupIds = idsOf(await GroupModel.find({ owner: { $in: userIds } }).select('_id'));
  const pageIds = idsOf(await PageModel.find({ owner: { $in: userIds } }).select('_id'));
  const postFilter = { $or: [{ author: { $in: userIds } }, { group: { $in: groupIds } }, { page: { $in: pageIds } }] };
  const postIds = idsOf(await PostModel.find(postFilter).select('_id'));
  // Cuộc trò chuyện của nhóm / trang bulk, hoặc có tài khoản bulk tham gia
  const conversationFilter = { $or: [{ group: { $in: groupIds } }, { page: { $in: pageIds } }, { participants: { $in: userIds } }] };
  const conversationIds = idsOf(await ConversationModel.find(conversationFilter).select('_id'));

  // 2. Xoá lần lượt (dữ liệu "con" trước, tài khoản sau cùng) và ghi lại đã xoá bao nhiêu
  const summary: string[] = [];
  async function remove(label: string, model: DeletableModel, filter: object) {
    const result = await model.deleteMany(filter);
    summary.push(`${result.deletedCount} ${label}`);
  }
  await remove('stories', StoryModel, { user: { $in: userIds } });
  await remove('messages', MessageModel, { conversation: { $in: conversationIds } });
  await remove('conversations', ConversationModel, { _id: { $in: conversationIds } });
  // Thông báo của / từ tài khoản bulk, và thông báo trỏ tới nhóm / trang bulk (vd lời mời vào nhóm gửi cho tài khoản demo)
  const targetIds = [...groupIds, ...pageIds].map(String);
  await remove('notifications', NotificationModel, {
    $or: [{ user: { $in: userIds } }, { actor: { $in: userIds } }, { targetType: { $in: ['group', 'page'] }, targetId: { $in: targetIds } }],
  });
  await remove('events', GroupEventModel, { $or: [{ group: { $in: groupIds } }, { page: { $in: pageIds } }, { creator: { $in: userIds } }] });
  await remove('scheduledPosts', ScheduledPostModel, { page: { $in: pageIds } });
  await remove('comments', CommentModel, { $or: [{ author: { $in: userIds } }, { post: { $in: postIds } }] });
  await remove('posts', PostModel, { _id: { $in: postIds } });
  await remove('groupMembers', GroupMemberModel, { $or: [{ group: { $in: groupIds } }, { user: { $in: userIds } }] });
  await remove('groups', GroupModel, { _id: { $in: groupIds } });
  await remove('pageReviews', PageReviewModel, { $or: [{ page: { $in: pageIds } }, { user: { $in: userIds } }] });
  await remove('pageFollows', PageFollowModel, { $or: [{ page: { $in: pageIds } }, { user: { $in: userIds } }] });
  await remove('pages', PageModel, { _id: { $in: pageIds } });
  await remove('follows', FollowModel, { $or: [{ follower: { $in: userIds } }, { following: { $in: userIds } }] });
  await remove('friendships', FriendshipModel, { $or: [{ userA: { $in: userIds } }, { userB: { $in: userIds } }] });
  await remove('users', UserModel, { _id: { $in: userIds } });

  log(`Đã xoá: ${summary.join(', ')}`);
}
