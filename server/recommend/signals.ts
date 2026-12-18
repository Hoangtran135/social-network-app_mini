import { SignalModel, SignalType } from '../models/Signal';
import { Doc, getId } from '../format';

// Ghi lại HÀNH VI của người dùng với một bài viết (xem, dừng lại đọc, bấm, lưu, chia sẻ, ẩn...).
// Đây là nguyên liệu để tính hồ sơ sở thích (profile.ts).

/** `ms`: thời gian dừng lại đọc, chỉ dùng cho loại 'dwell'. */
export async function recordSignal(userId: string, post: Doc, type: SignalType, ms?: number) {
  const author = getId(post.author);
  if (author === userId) return; // bài của chính mình không nói lên sở thích
  try {
    await SignalModel.create({ user: userId, post: post._id, author, type, ms, topics: post.topics ?? [] });
  } catch {
    // Không ghi được hành vi thì bỏ qua: không được làm hỏng thao tác chính (lưu, chia sẻ, ẩn bài...)
  }
}
