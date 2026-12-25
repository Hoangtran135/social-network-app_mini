import mongoose, { Schema } from 'mongoose';

// Model Tín hiệu hành vi: những gì một người LÀM với một bài viết (thả cảm xúc, xem, dừng lại đọc, bấm, lưu, chia sẻ, ẩn, "không quan tâm"),
// kèm chủ đề của bài tại thời điểm đó. Thuật toán gợi ý (thư mục server/recommend/) dùng để hiểu sở thích thật của từng người, kể cả khi họ không bấm Thích.
// Tự xoá sau 45 ngày (TTL) để hồ sơ sở thích luôn phản ánh thói quen gần đây.

export const SIGNAL_TYPES = ['react', 'view', 'dwell', 'click', 'save', 'share', 'hide', 'not_interested'] as const;
export type SignalType = (typeof SIGNAL_TYPES)[number];

const signalSchema = new Schema(
  {
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    post: { type: Schema.Types.ObjectId, ref: 'Post', required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User' },
    type: { type: String, enum: SIGNAL_TYPES, required: true },
    // dwell: số mili-giây người dùng dừng lại ở bài (các loại khác không dùng)
    ms: Number,
    topics: [String],
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

signalSchema.index({ user: 1, createdAt: -1 });
signalSchema.index({ createdAt: 1 }, { expireAfterSeconds: 45 * 24 * 3600 });

export const SignalModel = mongoose.models.Signal || mongoose.model('Signal', signalSchema);
