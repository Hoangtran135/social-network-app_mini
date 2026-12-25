// Bước 7 của dữ liệu demo: thông báo (chủ yếu cho tài khoản demo "hoang" để chuông có sẵn thông báo).
import { NotificationModel } from '../../server/models/Notification';
import { DAY, HOUR, MINUTE, ago } from './helpers';
import { CreatedPost } from './posts';
import { People } from './users';

/** Tạo 7 thông báo mẫu, trỏ tới đúng các bài / trang cá nhân đã tạo ở các bước trước. */
export async function createNotifications(people: People, createdPosts: CreatedPost[]) {
  const { hoang, cam, bao, linh, duy, tung, phuc, ha } = people;

  // Tìm các bài mà thông báo sẽ trỏ tới
  const hoangPosts = createdPosts.filter((item) => String(item.author._id) === String(hoang._id));
  const wallPost = createdPosts.find((item) => item.post.wallOwner);
  const taggedPost = createdPosts.find((item) => item.post.taggedUsers?.length);
  if (!wallPost || !taggedPost) {
    throw new Error('Thiếu bài đăng lên tường hoặc bài gắn thẻ — kiểm tra lại bước tạo bài viết');
  }

  await NotificationModel.insertMany([
    {
      user: hoang._id,
      actor: cam._id,
      type: 'like',
      content: 'đã thả cảm xúc ❤️ Yêu thích về bài viết của bạn',
      targetType: 'post',
      targetId: String(hoangPosts[0].post._id),
      createdAt: ago(40 * MINUTE),
    },
    {
      user: hoang._id,
      actor: bao._id,
      type: 'system',
      content: 'đã đăng một bài viết lên tường nhà bạn.',
      targetType: 'post',
      targetId: String(wallPost.post._id),
      createdAt: ago(3 * HOUR),
    },
    {
      user: hoang._id,
      actor: linh._id,
      type: 'friend_request',
      content: 'đã gửi cho bạn một lời mời kết bạn.',
      targetType: 'profile',
      targetId: String(linh._id),
      createdAt: ago(5 * HOUR),
    },
    {
      user: hoang._id,
      actor: duy._id,
      type: 'system',
      content: 'đã gắn thẻ bạn trong một bài viết.',
      targetType: 'post',
      targetId: String(taggedPost.post._id),
      createdAt: ago(9 * HOUR),
    },
    {
      user: hoang._id,
      actor: tung._id,
      type: 'friend_request',
      content: 'đã gửi cho bạn một lời mời kết bạn.',
      targetType: 'profile',
      targetId: String(tung._id),
      createdAt: ago(26 * HOUR),
    },
    {
      user: hoang._id,
      actor: phuc._id,
      type: 'comment',
      content: 'đã bình luận về bài viết của bạn: "Tuyệt vời 👏..."',
      targetType: 'post',
      targetId: String(hoangPosts[1].post._id),
      createdAt: ago(2 * DAY),
      isRead: true,
    },
    {
      user: ha._id,
      actor: phuc._id,
      type: 'friend_request',
      content: 'đã gửi cho bạn một lời mời kết bạn.',
      targetType: 'profile',
      targetId: String(phuc._id),
      createdAt: ago(20 * HOUR),
    },
  ]);
}
