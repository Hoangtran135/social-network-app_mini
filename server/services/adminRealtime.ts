import { UserModel } from '../models/User';
import { emitToUsers } from '../socketServer';
import { getId } from '../format';

/** Đẩy sự kiện realtime tới mọi quản trị hệ thống (vd có báo cáo mới → con số ở menu quản trị tự tăng). */
export async function emitToAdmins(event: string, payload: unknown) {
  const admins = await UserModel.find({ role: 'admin', banned: { $ne: true } }).select('_id').lean();
  emitToUsers(admins.map(getId), event, payload);
}
