// TẠO DỮ LIỆU DEMO: xoá sạch database rồi tạo lại 12 người dùng, bạn bè, bài viết (kể cả kỷ niệm), bình luận,
// story, hội thoại, tin nhắn và thông báo. Chạy: npx tsx db/seed-demo.ts
// Mỗi bước nằm trong một file riêng ở thư mục db/demo/ (users, friends, posts, comments, stories, chats, notifications).

// Nạp biến môi trường từ .env để dùng đúng database của app (MONGODB_URI)
import 'dotenv/config';
import mongoose from 'mongoose';
import { UserModel } from '../server/models/User';
import { PostModel } from '../server/models/Post';
import { CommentModel } from '../server/models/Comment';
import { FriendRequestModel } from '../server/models/FriendRequest';
import { FriendshipModel } from '../server/models/Friendship';
import { FollowModel } from '../server/models/Follow';
import { ConversationModel } from '../server/models/Conversation';
import { MessageModel } from '../server/models/Message';
import { NotificationModel } from '../server/models/Notification';
import { StoryModel } from '../server/models/Story';
import { DEMO_PASSWORD, createUsers, namePeople } from './demo/users';
import { createFriendships } from './demo/friends';
import { countMemoryPosts, createPosts } from './demo/posts';
import { createComments } from './demo/comments';
import { createStories } from './demo/stories';
import { createConversations } from './demo/chats';
import { createNotifications } from './demo/notifications';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/social-network-app';

/** Xoá toàn bộ dữ liệu của các bảng mà script này sẽ tạo lại. */
async function clearAllData() {
  await Promise.all([
    UserModel.deleteMany({}),
    PostModel.deleteMany({}),
    CommentModel.deleteMany({}),
    FriendRequestModel.deleteMany({}),
    FriendshipModel.deleteMany({}),
    FollowModel.deleteMany({}),
    ConversationModel.deleteMany({}),
    MessageModel.deleteMany({}),
    NotificationModel.deleteMany({}),
    StoryModel.deleteMany({}),
  ]);
}

/**
 * Các bước chạy LẦN LƯỢT theo đúng thứ tự dưới đây: bước sau cần kết quả của bước trước
 * (ví dụ: phải có người dùng mới tạo được bạn bè, phải có bài viết mới tạo được bình luận).
 */
async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log(`Connected to ${MONGODB_URI}`);

  console.log('Xoá dữ liệu cũ...');
  await clearAllData();

  console.log('Tạo người dùng...');
  const users = await createUsers();
  const people = namePeople(users);

  console.log('Tạo quan hệ bạn bè...');
  const friendPairs = await createFriendships(people);

  console.log('Tạo bài viết...');
  const createdPosts = await createPosts(users, people, friendPairs);

  console.log('Tạo bình luận...');
  const commentCount = await createComments(createdPosts, users);

  console.log('Tạo story...');
  const storyCount = await createStories(people, users);

  console.log('Tạo hội thoại & tin nhắn...');
  const conversationCount = await createConversations(people);

  console.log('Tạo thông báo...');
  await createNotifications(people, createdPosts);

  console.log('\n✅ Seed demo hoàn tất!');
  console.log(`   - ${users.length} người dùng (mật khẩu chung: ${DEMO_PASSWORD})`);
  console.log(`   - ${createdPosts.length} bài viết (trong đó ${countMemoryPosts()} bài kỷ niệm đúng ngày này các năm trước)`);
  console.log(`   - ${commentCount} bình luận, ${storyCount} story, ${conversationCount} hội thoại`);
  console.log(`   - Tài khoản demo: ${people.hoang.email} / ${DEMO_PASSWORD}`);

  await mongoose.disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
