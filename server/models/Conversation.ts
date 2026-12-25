import mongoose, { Schema } from 'mongoose';

// Model Hội thoại: chat 1-1 hoặc nhóm chat, danh sách thành viên và biệt danh của từng người.
// Hai loại đặc biệt: chat chung của một NHÓM (group) và tin nhắn giữa một người với một TRANG (page + customer).

const conversationSchema = new Schema(
  {
    isGroup: { type: Boolean, default: false },
    // name, avatar: chỉ dùng cho nhóm chat
    name: String,
    avatar: String,
    participants: [{ type: Schema.Types.ObjectId, ref: 'User', required: true }],
    // Biệt danh: { idNgườiDùng: "biệt danh" }
    nicknames: { type: Map, of: String, default: {} },
    // Màu chủ đề của cuộc trò chuyện (dùng chung cho mọi thành viên); chưa đặt = màu mặc định của giao diện
    themeColor: String,
    // Người tạo nhóm chat: người duy nhất được xoá thành viên khác (rời nhóm thì chuyển cho người kế tiếp)
    createdBy: { type: Schema.Types.ObjectId, ref: 'User' },
    // Tin nhắn đang được ghim (hiện ở đầu cửa sổ chat)
    pinnedMessage: { type: Schema.Types.ObjectId, ref: 'Message' },
    // Những người đã tắt thông báo của cuộc trò chuyện này
    mutedBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    // Chat chung của một nhóm: thành viên đi theo thành viên của nhóm
    group: { type: Schema.Types.ObjectId, ref: 'Group' },
    // Tin nhắn với trang: customer là người nhắn tới trang, các thành viên còn lại là quản trị viên của trang
    page: { type: Schema.Types.ObjectId, ref: 'Page' },
    customer: { type: Schema.Types.ObjectId, ref: 'User' },
  },
  // updatedAt = lần cuối có tin nhắn, dùng để xếp hội thoại mới nhất lên đầu
  { timestamps: { createdAt: false, updatedAt: true } }
);

conversationSchema.index({ participants: 1, updatedAt: -1 });
conversationSchema.index({ page: 1, customer: 1 });
conversationSchema.index({ group: 1 });

export const ConversationModel = mongoose.models.Conversation || mongoose.model('Conversation', conversationSchema);
