import { AuditLogModel } from '../models/AuditLog';

type AuditTarget = 'user' | 'post' | 'comment' | 'group' | 'page' | 'report' | 'announcement';

/** Ghi nhật ký một việc quản trị viên đã làm (gọi SAU khi việc đó thành công). Vd action = 'user.ban', details = { reason }. */
export function logAdminAction(
  admin: string,
  action: string,
  targetType: AuditTarget,
  targetId: string,
  details?: Record<string, unknown>
) {
  return AuditLogModel.create({ admin, action, targetType, targetId, details });
}
