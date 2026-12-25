import mongoose, { Schema } from 'mongoose';

// Model Trang (fanpage) cho thương hiệu / doanh nghiệp / người nổi tiếng / cộng đồng: tên, danh mục, mô tả, ảnh, chủ trang,
// danh sách quản trị viên và số người theo dõi (cập nhật bằng $inc khi có người theo dõi / bỏ theo dõi).

export const PAGE_CATEGORIES = ['brand', 'business', 'community', 'public_figure', 'entertainment', 'education', 'nonprofit', 'other'] as const;

/** Nhãn nút kêu gọi hành động của trang (giao diện hiển thị tiếng Việt tương ứng). */
export const PAGE_CTA_LABELS = ['contact', 'shop', 'book', 'learn', 'call', 'sign_up'] as const;

const pageSchema = new Schema(
  {
    name: { type: String, required: true },
    category: { type: String, enum: PAGE_CATEGORIES, default: 'other' },
    description: { type: String, default: '' },
    website: String,
    address: String,
    avatar: String,
    cover: String,
    owner: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // Vai trò quản lý trang (không gồm chủ trang), giống Facebook:
    //   admins     — quản trị viên: làm được mọi việc trừ phân quyền và xoá trang
    //   editors    — biên tập viên: đăng / hẹn giờ / xoá bài, tạo sự kiện, trả lời tin nhắn, xem thống kê
    //   moderators — kiểm duyệt viên: trả lời tin nhắn gửi tới trang, xem thống kê
    admins: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    editors: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    moderators: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    followersCount: { type: Number, default: 0 },
    // Chủ đề của trang (như nhóm): dùng để gợi ý trang theo sở thích
    topics: [String],
    // Thông tin liên hệ + nút kêu gọi hành động (CTA) hiện ở đầu trang
    phone: String,
    email: String,
    hours: String,
    cta: { label: { type: String, enum: PAGE_CTA_LABELS }, url: String },
    // Điểm đánh giá trung bình (1–5) và số lượt đánh giá — cập nhật mỗi khi có đánh giá mới (server/routes/pages/reviews.ts)
    ratingAvg: { type: Number, default: 0 },
    ratingCount: { type: Number, default: 0 },
  },
  { timestamps: true }
);

pageSchema.index({ name: 1 });
pageSchema.index({ topics: 1, followersCount: -1 });
pageSchema.index({ followersCount: -1, createdAt: -1 });
pageSchema.index({ owner: 1 });
pageSchema.index({ admins: 1 });
pageSchema.index({ editors: 1 });
pageSchema.index({ moderators: 1 });

/** Các trường người dùng cần populate khi trả trang về (chủ trang + đội quản lý). */
export const PAGE_POPULATE = ['owner', 'admins', 'editors', 'moderators'];

export const PageModel = mongoose.models.Page || mongoose.model('Page', pageSchema);
