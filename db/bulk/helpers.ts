// Hằng số và hàm nhỏ dùng chung cho script tạo DỮ LIỆU LỚN (db/seedBulk.ts).
import mongoose from 'mongoose';

export type Id = mongoose.Types.ObjectId;

/**
 * Đọc một số từ dòng lệnh dạng "--ten=123" (vd npm run db:seed-bulk -- --users=2000); không có thì dùng giá trị mặc định.
 */
function numberOption(name: string, fallback: number) {
  const arg = process.argv.find((a) => a.startsWith(`--${name}=`));
  if (!arg) return fallback;
  const value = Number(arg.split('=')[1]);
  if (!Number.isInteger(value) || value < 1) throw new Error(`--${name} phải là số nguyên dương`);
  return value;
}

/** Số tài khoản sẽ tạo (mặc định 500, đổi bằng --users=...). */
export const USERS = numberOption('users', 500);
/** Số bài viết sẽ tạo (mặc định 10.000, đổi bằng --posts=...). */
export const POSTS = numberOption('posts', 10_000);
/** Số nhóm sẽ tạo (mặc định 30, đổi bằng --groups=...). */
export const GROUPS = numberOption('groups', 30);
/** Mỗi lần ghi vào database tối đa bao nhiêu bản ghi (ghi 10.000 bài một lúc sẽ quá nặng). */
export const BATCH = 1000;
/** Mọi tài khoản do script tạo có email dạng "bulkNNNN@seed.local" → dùng mẫu này để nhận ra và xoá đúng chúng. */
export const EMAIL_PATTERN = /@seed\.local$/;
/** Mật khẩu chung của mọi tài khoản bulk. */
export const PASSWORD = '123456';

/** In một dòng tiến độ (thụt vào 2 dấu cách cho dễ nhìn). */
export function log(message: string) {
  console.log(`  ${message}`);
}

/** Chia danh sách thành nhiều phần, mỗi phần tối đa `size` phần tử: [1,2,3,4,5] với size 2 → [[1,2],[3,4],[5]]. */
export function splitIntoChunks<T>(list: T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let start = 0; start < list.length; start += size) {
    chunks.push(list.slice(start, start + size));
  }
  return chunks;
}

/** Một model mongoose bất kỳ (chỉ cần có hàm insertMany). */
type InsertableModel<T> = { insertMany: (docs: unknown[], options?: unknown) => Promise<T[]> };

/** Ghi danh sách vào database theo từng lô BATCH bản ghi; trả về các bản ghi đã tạo (có _id), đúng thứ tự ban đầu. */
export async function insertInBatches<T>(model: InsertableModel<T>, docs: unknown[], options: unknown = { ordered: false }) {
  const created: T[] = [];
  for (const chunk of splitIntoChunks(docs, BATCH)) {
    const inserted = await model.insertMany(chunk, options);
    created.push(...inserted);
  }
  return created;
}

/** Đếm số lần mỗi khoá xuất hiện, ví dụ đếm số bình luận của từng bài: khoá = id bài. */
export function countBy<T>(items: T[], keyOf: (item: T) => string) {
  const counts = new Map<string, number>();
  for (const item of items) {
    const key = keyOf(item);
    const current = counts.get(key) || 0;
    counts.set(key, current + 1);
  }
  return counts;
}
