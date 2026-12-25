// DỮ LIỆU BỔ SUNG, chạy SAU seedDemo.ts và seedBulk.ts:
//   1. Làm mới bài viết: viết lại bài trùng nội dung, thay ảnh lạc đề bằng ảnh đúng nội dung.
//   2. Nhóm và trang có đủ ảnh đại diện / ảnh bìa; tạo thêm nhóm cho đủ 300 nhóm (kèm thành viên, bài viết, bình luận).
//   3. Dữ liệu cho chức năng mới của Nhóm / Trang: lời mời, cấm, chờ duyệt, sự kiện, vai trò trên trang, bài hẹn giờ.
//   4. Tin nhắn: chat chung của nhóm, hộp thư của trang, chat bạn bè có trả lời / ghim / tin thoại / ảnh / cảm xúc.
// Chỉ THÊM hoặc sửa dữ liệu mẫu; chạy lại nhiều lần cũng không tạo trùng (phần nào đã có thì bỏ qua).
//   npm run db:seed-extras
// Mỗi bước nằm trong một file ở thư mục db/extras/.

// Nạp biến môi trường từ .env để dùng đúng database của app (MONGODB_URI)
import 'dotenv/config';
import mongoose from 'mongoose';
import { loadPeople } from './extras/people';
import { refreshPosts } from './extras/posts';
import { seedGroupsAndPages } from './extras/groups';
import { seedCommunityFeatures } from './extras/community';
import { seedChats } from './extras/chats';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/social-network-app';

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log(`Kết nối database "${mongoose.connection.name}"`); // không in cả MONGODB_URI vì trong đó có thể có mật khẩu

  const started = Date.now();
  const people = await loadPeople();
  console.log('1. Làm mới bài viết');
  await refreshPosts();
  console.log('2. Nhóm và trang');
  await seedGroupsAndPages(people);
  console.log('3. Chức năng mới của nhóm và trang');
  await seedCommunityFeatures(people);
  console.log('4. Tin nhắn');
  await seedChats(people);

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`Xong sau ${seconds} giây.`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
