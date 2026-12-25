// Nạp biến môi trường từ .env để dùng đúng database của app (MONGODB_URI)
import 'dotenv/config';
import mongoose from 'mongoose';
import { PostModel } from '../server/models/Post';
import { GroupModel } from '../server/models/Group';
import { PageModel } from '../server/models/Page';
import { classifyText } from '../server/utils/topics';

// Gán nhãn chủ đề cho dữ liệu CŨ (bài viết, nhóm, trang tạo trước khi có tính năng nhãn chủ đề),
// để bảng tin "Dành cho bạn" và gợi ý kết bạn theo sở thích dùng được ngay.
// Chỉ đụng tới bản ghi CHƯA có nhãn; chạy lại nhiều lần vẫn an toàn.
//   npx tsx db/backfillTopics.ts

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/social-network-app';
const BATCH = 1000;

interface Labelable {
  _id: mongoose.Types.ObjectId;
  content?: string;
  name?: string;
  description?: string;
}

/** Gán nhãn theo từng lô cho một collection; `textOf` lấy đoạn chữ cần phân loại của một bản ghi. */
async function backfill(label: string, collection: mongoose.mongo.Collection, textOf: (doc: Labelable) => string) {
  let checked = 0;
  let labeled = 0;
  let lastId: mongoose.Types.ObjectId | undefined;
  while (true) {
    // Chưa có nhãn = thiếu trường hoặc mảng rỗng. Đi lần lượt theo _id để bản ghi không phân loại được không bị xét lại.
    const filter: mongoose.mongo.Filter<mongoose.mongo.Document> = { $or: [{ topics: { $exists: false } }, { topics: { $size: 0 } }] };
    if (lastId) filter._id = { $gt: lastId };
    const docs = await collection
      .find<Labelable>(filter, { projection: { content: 1, name: 1, description: 1 } })
      .sort({ _id: 1 })
      .limit(BATCH)
      .toArray();
    if (docs.length === 0) break;

    const updates = [];
    for (const doc of docs) {
      const topics = classifyText(textOf(doc));
      if (topics.length > 0) updates.push({ updateOne: { filter: { _id: doc._id }, update: { $set: { topics } } } });
    }
    if (updates.length > 0) await collection.bulkWrite(updates);

    labeled += updates.length;
    checked += docs.length;
    lastId = docs[docs.length - 1]._id;
  }
  console.log(`${label}: gán nhãn ${labeled}/${checked} bản ghi chưa có nhãn`);
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  await backfill('Bài viết', PostModel.collection, (doc) => doc.content ?? '');
  await backfill('Nhóm', GroupModel.collection, (doc) => `${doc.name ?? ''} ${doc.description ?? ''}`);
  await backfill('Trang', PageModel.collection, (doc) => `${doc.name ?? ''} ${doc.description ?? ''}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
