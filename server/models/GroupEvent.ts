import mongoose, { Schema } from 'mongoose';

// Model Sự kiện của nhóm: quản trị viên tạo, thành viên bấm "Sẽ tham gia" hoặc "Quan tâm" (mỗi người chỉ ở một trạng thái).

const groupEventSchema = new Schema(
  {
    group: { type: Schema.Types.ObjectId, ref: 'Group', required: true },
    creator: { type: Schema.Types.ObjectId, ref: 'User', required: true },
    title: { type: String, required: true },
    description: { type: String, default: '' },
    location: { type: String, default: '' },
    startsAt: { type: Date, required: true },
    endsAt: Date,
    going: [{ type: Schema.Types.ObjectId, ref: 'User' }],
    interested: [{ type: Schema.Types.ObjectId, ref: 'User' }],
  },
  { timestamps: true }
);

groupEventSchema.index({ group: 1, startsAt: 1 });

export const GroupEventModel = mongoose.models.GroupEvent || mongoose.model('GroupEvent', groupEventSchema);
