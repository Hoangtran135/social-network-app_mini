import mongoose, { Schema } from 'mongoose';

// Model Bài hẹn giờ của trang: chưa phải bài viết thật nên không lọt vào bảng tin, tìm kiếm, hashtag...
// Đến giờ (publishAt) thì server tạo bài viết thật từ `fields` rồi xoá bản hẹn giờ (server/services/pagePosts.ts).

const scheduledPostSchema = new Schema(
  {
    page: { type: Schema.Types.ObjectId, ref: 'Page', required: true },
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // Nội dung bài đúng như lúc đăng thường (đã kiểm tra bằng schedulePagePostSchema): content, images, video, poll...
    fields: { type: Schema.Types.Mixed, required: true },
    publishAt: { type: Date, required: true },
  },
  { timestamps: true }
);

scheduledPostSchema.index({ publishAt: 1 });
scheduledPostSchema.index({ page: 1, publishAt: 1 });

export const ScheduledPostModel = mongoose.models.ScheduledPost || mongoose.model('ScheduledPost', scheduledPostSchema);
