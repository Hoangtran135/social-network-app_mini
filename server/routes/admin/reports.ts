import { Router } from 'express';
import { ReportModel } from '../../models/Report';
import { validate, handleReportSchema } from '../../validation';
import { pageParams } from '../../utils/pagination';
import { containsRegex } from '../../utils/regex';
import { logAdminAction } from '../../services/auditLog';
import { createNotification } from '../../services/createNotification';
import { emitToAdmins } from '../../services/adminRealtime';
import { getId } from '../../format';
import { adminReportToJson } from './format';
import { findUserIdsByName, PERSON_FIELDS, searchText } from './helpers';
import { removeTarget, RemovableType } from './removal';

// Báo cáo vi phạm do người dùng gửi: xem, xử lý (có thể gỡ luôn nội dung) hoặc bỏ qua.
// Trạng thái một báo cáo: pending (đang chờ) → resolved (đã xử lý) hoặc dismissed (bỏ qua).

export const adminReportsRouter = Router();

const POPULATE_REPORT = [
  { path: 'reporter', select: PERSON_FIELDS },
  { path: 'handledBy', select: PERSON_FIELDS },
];

/** Danh sách báo cáo. Lọc theo ?status=; tìm ?q= trong tên nội dung, mô tả, tên người báo cáo. */
adminReportsRouter.get('/', async (req, res) => {
  const filter: Record<string, unknown> = {};
  const status = String(req.query.status);
  if (['pending', 'resolved', 'dismissed'].includes(status)) filter.status = status;
  const query = searchText(req.query.q);
  if (query) {
    const regex = containsRegex(query);
    const reporterIds = await findUserIdsByName(query);
    filter.$or = [{ targetName: regex }, { description: regex }, { reporter: { $in: reporterIds } }];
  }

  const { limit, skip } = pageParams(req.query, 30);
  const [reports, total, pending] = await Promise.all([
    ReportModel.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).populate(POPULATE_REPORT),
    ReportModel.countDocuments(filter),
    ReportModel.countDocuments({ status: 'pending' }),
  ]);
  res.json({ reports: reports.map(adminReportToJson), total, pending });
});

/** Xử lý một báo cáo. `removeContent`: gỡ luôn nội dung bị báo cáo. Người báo cáo nhận thông báo kết quả. */
adminReportsRouter.patch('/:id', validate(handleReportSchema), async (req, res) => {
  const { status, note, removeContent } = req.body;
  const adminId = req.userId;
  const report = await ReportModel.findById(req.params.id);
  if (!report) return res.status(404).json({ error: 'Không tìm thấy báo cáo.' });
  if (report.status !== 'pending') return res.status(409).json({ error: 'Báo cáo này đã được xử lý.' });

  const { targetType, targetId } = report;
  const isResolved = status === 'resolved';
  // Chỉ gỡ nội dung khi XÁC NHẬN báo cáo, và không "gỡ" được một người dùng (người dùng thì khoá tài khoản)
  const canRemove = isResolved && targetType !== 'user';
  if (removeContent && !canRemove) {
    const error =
      'Chỉ gỡ được bài viết, bình luận, nhóm hoặc trang khi xác nhận báo cáo; với người dùng hãy dùng khoá tài khoản.';
    return res.status(400).json({ error });
  }

  const removed = removeContent ? await removeTarget(targetType as RemovableType, targetId, adminId) : null;
  // Đã gỡ nội dung → đóng luôn mọi báo cáo đang chờ về cùng nội dung đó; không gỡ → chỉ đóng báo cáo này
  const reportsToClose = removed ? { targetType, targetId, status: 'pending' } : { _id: report._id };
  const resolutionNote = note || undefined;
  await ReportModel.updateMany(reportsToClose, { status, resolutionNote, handledBy: adminId, handledAt: new Date() });

  const action = isResolved ? 'report.resolve' : 'report.dismiss';
  const details = { targetType, targetId, removed: !!removed, note: resolutionNote };
  await logAdminAction(adminId, action, 'report', report.id, details);

  await createNotification({
    user: getId(report.reporter),
    actor: adminId,
    type: 'system',
    content: isResolved
      ? 'Cảm ơn bạn, báo cáo của bạn đã được xử lý.'
      : 'Báo cáo của bạn đã được xem xét và không phát hiện vi phạm.',
    targetType: 'system',
  });
  const updated = await ReportModel.findById(report._id).populate(POPULATE_REPORT);
  res.json({ report: adminReportToJson(updated) });
  await emitToAdmins('report:update', { id: report.id, status });
});
