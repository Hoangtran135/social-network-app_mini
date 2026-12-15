// Nạp biến môi trường từ .env để dùng đúng database của app (MONGODB_URI)
import 'dotenv/config';
import mongoose from 'mongoose';
import { PostModel } from '../server/models/Post';
import { GroupModel } from '../server/models/Group';
import { PageModel } from '../server/models/Page';
import { classifyText } from '../server/topics';

// Gán nhãn chủ đề cho dữ liệu CŨ (bài viết, nhóm, trang tạo trước khi có tính năng nhãn chủ đề) để gợi ý theo sở thích dùng được ngay.
// Chỉ đụng tới bản ghi CHƯA có nhãn; chạy lại nhiều lần vẫn an toàn.   npx tsx db/backfill-topics.ts

const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/social-network-app';
const BATCH = 1000;

/** Gán nhãn theo từng lô cho một collection; `text` lấy nội dung cần phân loại của một bản ghi. */
async function backfill(name: string, model: typeof PostModel, text: (doc: { content?: string; name?: string; description?: string }) => string) {
  let done = 0;
  let labeled = 0;
  let lastId: unknown;
  for (;;) {
    // Chưa có nhãn = thiếu trường hoặc mảng rỗng; phân trang theo _id để bản ghi không phân loại được không bị xét lại
    const filter = { $or: [{ topics: { $exists: false } }, { topics: { $size: 0 } }], ...(lastId ? { _id: { $gt: lastId } } : {}) };
    const docs = await model.find(filter).sort({ _id: 1 }).limit(BATCH).select('content name description').lean();
    if (!docs.length) break;
    const ops = docs.flatMap((d: { _id: unknown; content?: string; name?: string; description?: string }) => {
      const topics = classifyText(text(d));
      return topics.length ? [{ updateOne: { filter: { _id: d._id }, update: { $set: { topics } } } }] : [];
    });
    if (ops.length) await model.bulkWrite(ops);
    labeled += ops.length;
    done += docs.length;
    lastId = docs[docs.length - 1]._id;
  }
  console.log(`${name}: gán nhãn ${labeled}/${done} bản ghi chưa có nhãn`);
}

async function main() {
  await mongoose.connect(MONGODB_URI);
  await backfill('Bài viết', PostModel, (d) => d.content ?? '');
  await backfill('Nhóm', GroupModel as unknown as typeof PostModel, (d) => `${d.name ?? ''} ${d.description ?? ''}`);
  await backfill('Trang', PageModel as unknown as typeof PostModel, (d) => `${d.name ?? ''} ${d.description ?? ''}`);
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
