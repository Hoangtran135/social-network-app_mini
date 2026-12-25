import mongoose, { Schema } from 'mongoose';

// Model Tin nhắn trong một hội thoại: nội dung, tệp đính kèm (ảnh, video, ghi âm), bài viết được chia sẻ, ai đã đọc, cảm xúc,
// tin đang được trả lời và thời điểm sửa.

const messageSchema = new Schema(
  {
    conversation: { type: Schema.Types.ObjectId, ref: 'Conversation', required: true },
    // Tin nhắn hệ thống (vd "A đã đổi biệt danh...") không có người gửi
    sender: { type: Schema.Types.ObjectId, ref: 'User' },
    kind: { type: String, enum: ['text', 'system'], default: 'text' },
    content: { type: String, default: '' },
    sharedPostId: { type: Schema.Types.ObjectId, ref: 'Post' },
    // Loại tệp: image = ảnh, file = video, audio = tin nhắn thoại (ghi âm)
    attachments: [{ type: { type: String, enum: ['image', 'file', 'audio'] }, url: String, name: String, size: String, _id: false }],
    // Tin nhắn đang được trả lời (hiện trích dẫn phía trên)
    replyTo: { type: Schema.Types.ObjectId, ref: 'Message' },
    // Lần sửa gần nhất; có giá trị thì giao diện hiện nhãn "đã chỉnh sửa"
    editedAt: Date,
    readBy: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    // Những người đã NHẬN được tin (thiết bị của họ đã báo về qua socket) — chưa chắc đã xem
    deliveredTo: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    // Những người đã chọn "Xoá với tôi": tin ẩn với họ nhưng người khác vẫn thấy
    deletedFor: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    // Thu hồi = không xoá bản ghi, chỉ đánh dấu và xoá nội dung
    isRecalled: { type: Boolean, default: false },
    // Cảm xúc: { idNgườiDùng: "emoji" } — mỗi người một cảm xúc
    reactions: { type: Map, of: String, default: {} },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

messageSchema.index({ conversation: 1, createdAt: 1 });

export const MessageModel = mongoose.models.Message || mongoose.model('Message', messageSchema);
