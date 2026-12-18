// Hàm nhỏ dùng chung khi đổi dữ liệu sang JSON.

// Document của Mongoose có thể mang bất kỳ trường nào, nên dùng kiểu "lỏng" cho gọn
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export type Doc = any;

/** Lấy id dạng chuỗi, dù là ObjectId hay document đã populate. */
export function getId(doc: Doc): string {
  return doc?._id ? doc._id.toString() : doc?.toString?.() ?? '';
}

export const isoDate = (d: Date | string | undefined) => (d ? new Date(d).toISOString() : undefined);
export const notEmpty = <T>(arr: T[] | undefined) => (arr && arr.length > 0 ? arr : undefined);
