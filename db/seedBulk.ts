// DỮ LIỆU LỚN để thử hiệu năng và tìm kiếm: mặc định 500 tài khoản + 10.000 bài viết đa dạng (bài ngắn / dài, nhiều ảnh, video, check-in,
// gắn thẻ, chia sẻ, đăng lên tường, đã sửa), cùng bạn bè, theo dõi, 30 nhóm, trang, reel, story và bình luận.
// Video là video thật, mỗi bài một video khác nhau (kho trong db/seedVideos.json); ảnh lấy theo chủ đề từ db/seedImages.json.
// KHÔNG xoá dữ liệu có sẵn (khác seedDemo.ts): chỉ THÊM. Tài khoản tạo ra có email "bulkNNNN@seed.local", mật khẩu "123456".
//   npm run db:seed-bulk            → tạo dữ liệu (nếu đã có thì dừng, không tạo trùng)
//   npm run db:seed-bulk -- --users=3000 --posts=50000 --groups=120   → tạo nhiều hơn
//   npm run db:seed-bulk -- --reset → xoá toàn bộ dữ liệu do script này tạo (không đụng dữ liệu khác)
// Lưu ý: story tự hết hạn sau 24 giờ (MongoDB TTL) — chạy lại (--reset rồi tạo lại) để có story mới.
// Mỗi bước nằm trong một file ở thư mục db/bulk/; nội dung và bộ sinh số ngẫu nhiên nằm ở seedContent.ts / seedRandom.ts.

// Nạp biến môi trường từ .env để dùng đúng database của app (MONGODB_URI)
import 'dotenv/config';
import mongoose from 'mongoose';
import { UserModel } from '../server/models/User';
import { EMAIL_PATTERN, GROUPS, PASSWORD, POSTS, USERS } from './bulk/helpers';
import { VIDEO_COUNT } from './seedVideos';
import { resetBulk } from './bulk/reset';
import { createRelations, createUsers } from './bulk/users';
import { createGroups } from './bulk/groups';
import { createPages } from './bulk/pages';
import { createPosts } from './bulk/posts';
import { createComments } from './bulk/comments';
import { createStories } from './bulk/stories';

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/social-network-app';

async function main() {
  await mongoose.connect(MONGODB_URI);
  console.log(`Kết nối database "${mongoose.connection.name}"`); // không in cả MONGODB_URI vì trong đó có thể có mật khẩu

  if (process.argv.includes('--reset')) {
    console.log('Xoá dữ liệu bulk cũ...');
    await resetBulk();
    return;
  }
  if (await UserModel.exists({ email: EMAIL_PATTERN })) {
    console.log('Đã có dữ liệu bulk. Chạy với --reset để xoá trước nếu muốn tạo lại.');
    return;
  }

  // Các bước chạy LẦN LƯỢT: bước sau cần kết quả của bước trước (có tài khoản mới tạo được nhóm, có bài mới tạo được bình luận...)
  console.log(`Tạo ${USERS} tài khoản, ${GROUPS} nhóm và ${POSTS} bài viết (kho ${VIDEO_COUNT} video)...`);
  const started = Date.now();
  const users = await createUsers();
  await createRelations(users.ids);
  const groups = await createGroups(users.ids);
  const pages = await createPages(users.ids);
  const posts = await createPosts(users, groups, pages);
  await createComments(users.ids, posts, groups);
  await createStories(users.ids);

  const seconds = ((Date.now() - started) / 1000).toFixed(1);
  console.log(`Xong sau ${seconds} giây. Đăng nhập thử: bulk0001@seed.local / ${PASSWORD}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
