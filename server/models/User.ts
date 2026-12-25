import mongoose, { Schema } from 'mongoose';

// Model Người dùng: thông tin tài khoản, hồ sơ cá nhân, trạng thái online và danh sách người đã chặn.

/** Các tình trạng mối quan hệ được chọn trong hồ sơ (chữ hiển thị nằm ở src/utils/profileInfo.ts). */
export const RELATIONSHIP_STATUSES = ['single', 'dating', 'engaged', 'married', 'complicated'] as const;
/** Giới tính chọn lúc đăng ký: nam, nữ, khác (chữ hiển thị nằm ở src/utils/profileInfo.ts). */
export const GENDERS = ['male', 'female', 'other'] as const;

const userSchema = new Schema(
  {
    name: { type: String, required: true },
    username: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true, lowercase: true },
    // Mật khẩu đã băm bằng bcrypt, KHÔNG lưu mật khẩu gốc
    passwordHash: { type: String, required: true },
    // Tăng 1 mỗi lần đổi mật khẩu → token đã cấp trước đó hết dùng được (xem checkToken trong jwtAuth.ts)
    tokenVersion: { type: Number, default: 0 },
    avatar: { type: String, default: '' },
    coverImage: String,
    bio: String,
    workplace: String,
    education: String,
    location: String,
    website: String,
    // Ngày sinh dạng "YYYY-MM-DD". Người khác chỉ thấy ngày + tháng (xem userToJson), năm sinh chỉ chính chủ thấy.
    birthDate: String,
    // Giới tính: một trong GENDERS (kiểm tra ở server/validation/account.ts)
    gender: String,
    // Tình trạng mối quan hệ: một trong RELATIONSHIP_STATUSES (kiểm tra ở server/validation/account.ts); chuỗi rỗng = không hiển thị
    relationship: String,
    // Khung quanh ảnh đại diện (none = không khung) và liên kết mạng xã hội hiển thị trên hồ sơ
    avatarFrame: { type: String, enum: ['none', 'blue', 'green', 'rose', 'gold', 'rainbow'], default: 'none' },
    socialLinks: {
      facebook: String,
      github: String,
      linkedin: String,
      twitter: String,
      instagram: String,
      youtube: String,
      tiktok: String,
    },
    isOnline: { type: Boolean, default: false },
    lastActive: Date,
    // Dùng cho "Quên mật khẩu": bản băm của mã trong email và thời điểm mã hết hạn
    resetTokenHash: String,
    resetTokenExpires: Date,
    blockedUsers: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    // Câu hỏi làm quen sau khi đăng ký: chủ đề quan tâm (id trong server/utils/topics.ts) và mục đích dùng mạng xã hội — dùng để gợi ý bài viết / bạn bè từ ngày đầu
    interests: [String],
    purposes: [String],
    // Quản trị hệ thống: 'admin' vào được trang /admin. Tài khoản bị khoá (banned) không đăng nhập / dùng API / kết nối realtime được.
    role: { type: String, enum: ['user', 'admin'], default: 'user' },
    banned: { type: Boolean, default: false },
    banReason: String,
    bannedAt: Date,
  },
  // Tự lưu thời điểm tạo tài khoản vào trường joinDate
  { timestamps: { createdAt: 'joinDate', updatedAt: false } }
);

export const UserModel = mongoose.models.User || mongoose.model('User', userSchema);
