// Nạp biến môi trường từ .env để dùng đúng database của app (MONGODB_URI)
import 'dotenv/config';
import mongoose from 'mongoose';
import { FriendshipModel } from '../server/models/Friendship';
import { FollowModel } from '../server/models/Follow';

// Bổ sung "theo dõi 2 chiều" cho các cặp bạn bè CŨ (tạo trước khi có quy tắc "kết bạn = tự động theo dõi").
// Chỉ THÊM bản ghi theo dõi còn thiếu, không xoá hay sửa gì khác; chạy lại nhiều lần vẫn an toàn.
//   npx tsx db/backfill-follows.ts

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/social-network-app';

async function main() {
  await mongoose.connect(MONGODB_URI);
  const friendships = await FriendshipModel.find().select('userA userB').lean();

  // Mỗi cặp bạn bè cần 2 bản ghi: A theo dõi B và B theo dõi A
  const ops = friendships.flatMap((f: { userA: unknown; userB: unknown }) => [
    { follower: f.userA, following: f.userB },
    { follower: f.userB, following: f.userA },
  ]).map((pair) => ({
    // upsert + $setOnInsert: đã có thì giữ nguyên, chưa có thì tạo mới
    updateOne: { filter: pair, update: { $setOnInsert: pair }, upsert: true },
  }));

  if (ops.length > 0) {
    const result = await FollowModel.bulkWrite(ops);
    console.log(`Đã thêm ${result.upsertedCount} bản ghi theo dõi còn thiếu (xét ${friendships.length} cặp bạn bè).`);
  } else {
    console.log('Không có cặp bạn bè nào.');
  }
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
