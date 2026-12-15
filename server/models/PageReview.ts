import mongoose, { Schema } from 'mongoose';

// Model Đánh giá trang: mỗi người đánh giá một trang MỘT lần (1–5 sao + nhận xét); đánh giá lại thì cập nhật bản cũ.

const pageReviewSchema = new Schema(
  {
    page: { type: Schema.Types.ObjectId, ref: 'Page', required: true },
    user: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    text: { type: String, default: '' },
  },
  { timestamps: true }
);

pageReviewSchema.index({ page: 1, user: 1 }, { unique: true });
pageReviewSchema.index({ page: 1, createdAt: -1 });

export const PageReviewModel = mongoose.models.PageReview || mongoose.model('PageReview', pageReviewSchema);
