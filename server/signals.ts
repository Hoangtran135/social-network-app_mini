import { SignalModel, SignalType } from './models/Signal';
import { Doc, getId } from './formatResponse';

// Ghi một tín hiệu hành vi (xem, dừng lại đọc, bấm, lưu, chia sẻ, ẩn...) của người dùng với một bài viết — nguyên liệu cho hồ sơ sở thích (server/recommend.ts).
// Bài của chính mình không tính (không nói lên sở thích). Lỗi ghi tín hiệu không bao giờ làm hỏng thao tác chính.

export async function recordSignal(userId: string, post: Doc, type: SignalType, ms?: number) {
  const author = getId(post.author);
  if (author === userId) return;
  await SignalModel.create({ user: userId, post: post._id, author, type, ms, topics: post.topics ?? [] }).catch(() => {});
}
