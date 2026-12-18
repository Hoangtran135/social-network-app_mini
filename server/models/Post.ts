import mongoose, { Schema } from 'mongoose';

// Model Bài viết: nội dung, ảnh/video, quyền riêng tư, người được gắn thẻ, cảm xúc, người đã lưu,
// hashtag, lịch sử chỉnh sửa, trạng thái tắt bình luận và danh sách người đã ẩn bài.

/** Một lựa chọn của thăm dò ý kiến: chữ hiển thị + danh sách người đã chọn. */
const pollOptionSchema = new Schema(
  {
    text: { type: String, required: true },
    votes: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { _id: false },
);

/** Thăm dò ý kiến gắn vào bài: các lựa chọn, có cho chọn nhiều không, hạn bình chọn. */
const pollSchema = new Schema(
  {
    options: [pollOptionSchema],
    multiple: { type: Boolean, default: false },
    endsAt: Date,
  },
  { _id: false },
);

const postSchema = new Schema(
  {
    author: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    // Có giá trị khi bài được đăng lên tường (trang cá nhân) của người khác
    wallOwner: { type: Schema.Types.ObjectId, ref: 'User' },
    content: { type: String, default: '' },
    images: [String],
    video: String,
    privacy: { type: String, enum: ['public', 'friends', 'only_me'], default: 'public' },
    feeling: String,
    location: String,
    taggedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    // Mỗi người chỉ có 1 cảm xúc trên một bài
    reactions: [
      {
        type: { type: String, enum: ['like', 'love', 'haha', 'wow', 'sad', 'angry'], required: true },
        userId: { type: Schema.Types.ObjectId, ref: 'User', required: true },
        _id: false,
      },
    ],
    savedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    // Lưu sẵn số bình luận để không phải đếm lại mỗi lần hiển thị
    commentsCount: { type: Number, default: 0 },
    sharesCount: { type: Number, default: 0 },
    pinned: { type: Boolean, default: false },
    // Bình luận gốc được chủ bài ghim lên đầu khung bình luận (mỗi bài ghim tối đa 1 bình luận)
    pinnedComment: { type: Schema.Types.ObjectId, ref: 'Comment' },
    // Thời điểm sửa nội dung gần nhất (để hiện "đã chỉnh sửa")
    editedAt: Date,
    // Các phiên bản nội dung TRƯỚC mỗi lần sửa (editedAt = thời điểm bị thay thế)
    editHistory: [{ content: String, editedAt: Date, _id: false }],
    // #hashtag trong nội dung (chữ thường), tự tính lại mỗi khi nội dung đổi
    hashtags: [String],
    // Nhãn chủ đề của bài (id trong server/utils/topics.ts, tối đa 3): người đăng chọn, không chọn thì tự động gán theo nội dung. Dùng để gợi ý bài theo sở thích.
    topics: [String],
    // Chủ bài tắt bình luận: bình luận cũ vẫn xem được nhưng không ai viết thêm được
    commentsDisabled: { type: Boolean, default: false },
    // Những người đã chọn "Ẩn bài viết / không quan tâm" → bài không hiện ở bảng tin của họ
    hiddenBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    // Bài đăng trong nhóm: có giá trị 'group'. Bài nhóm luôn có privacy = 'only_me' để MỌI đường cũ (bảng tin, hashtag, chia sẻ, realtime...) mặc định ĐÓNG;
    // quyền xem thật sự do thành viên nhóm quyết định (server/rules/groupRules.ts). groupStatus: pending = đang chờ quản trị viên duyệt.
    group: { type: Schema.Types.ObjectId, ref: 'Group' },
    groupStatus: { type: String, enum: ['approved', 'pending'], default: 'approved' },
    // Bài đăng với tư cách một Trang (fanpage): author = quản trị viên đã đăng, page = trang. Luôn công khai.
    page: { type: Schema.Types.ObjectId, ref: 'Page' },
    // 'reel' = video ngắn (chỉ hiện ở mục Reels, không lên bảng tin / trang cá nhân); mặc định là bài viết thường
    kind: { type: String, enum: ['post', 'reel'], default: 'post' },
    viewsCount: { type: Number, default: 0 },
    // Thăm dò ý kiến: mỗi lựa chọn lưu danh sách người đã chọn (chỉ trả số lượng ra ngoài, không lộ ai chọn gì); endsAt = hạn bình chọn
    poll: {
      type: pollSchema,
      default: undefined,
    },
    // Bài thông báo của quản trị viên nhóm (nổi bật, luôn đứng đầu danh sách bài của nhóm)
    announcement: { type: Boolean, default: false },
  },
  { timestamps: true }
);

postSchema.index({ createdAt: -1 });
postSchema.index({ author: 1, createdAt: -1 });
postSchema.index({ savedBy: 1, createdAt: -1 }); // trang "Bài viết đã lưu"
postSchema.index({ wallOwner: 1 });
postSchema.index({ hashtags: 1, createdAt: -1 });
postSchema.index({ topics: 1, createdAt: -1 });
postSchema.index({ 'reactions.userId': 1, createdAt: -1 }); // hồ sơ sở thích: các bài một người đã thả cảm xúc
postSchema.index({ group: 1, groupStatus: 1, createdAt: -1 });
postSchema.index({ page: 1, createdAt: -1 });
postSchema.index({ kind: 1, createdAt: -1 });

export const PostModel = mongoose.models.Post || mongoose.model('Post', postSchema);
