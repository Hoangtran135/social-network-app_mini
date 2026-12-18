import React from 'react';
import { Link } from 'react-router-dom';
import { Check, X, Trash2, ExternalLink, CheckCircle2, XCircle } from 'lucide-react';
import { AdminReport, ReportStatus } from '../../types';
import { timeAgo } from '../../utils/format';
import { REPORT_REASON_LABELS, REPORT_TARGET_LABELS } from '../../utils/adminLabels';
import { Person, Pill } from './AdminUi';

// Thẻ một báo cáo vi phạm ở trang /admin/reports: đối tượng bị báo cáo, lý do, người báo cáo,
// các nút xử lý (khi còn chờ) hoặc kết quả xử lý (khi đã xong).

const STATUS_PILL: Record<ReportStatus, React.ReactNode> = {
  pending: <Pill tone="amber">Chờ xử lý</Pill>,
  resolved: <Pill tone="green">Đã xử lý</Pill>,
  dismissed: <Pill>Đã bỏ qua</Pill>,
};

/** Đường dẫn xem đối tượng bị báo cáo; bình luận không có trang riêng nên trả về undefined. */
function targetLink(report: AdminReport) {
  switch (report.targetType) {
    case 'post':
      return `/post/${report.targetId}`;
    case 'user':
      return `/profile/${report.targetId}`;
    case 'group':
      return `/groups/${report.targetId}`;
    case 'page':
      return `/pages/${report.targetId}`;
    default:
      return undefined;
  }
}

interface PendingActionsProps {
  report: AdminReport;
  busy: boolean;
  onDecide: (status: 'resolved' | 'dismissed', removeContent: boolean) => void;
}

/** Các nút xử lý một báo cáo đang chờ. Báo cáo người dùng thì không "gỡ" được (muốn khoá tài khoản thì sang trang Người dùng). */
const PendingActions: React.FC<PendingActionsProps> = ({ report, busy, onDecide }) => {
  const isUserReport = report.targetType === 'user';
  return (
    <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap gap-2">
      {!isUserReport && (
        <button disabled={busy} onClick={() => onDecide('resolved', true)} className="btn-danger btn-sm">
          <Trash2 className="w-3.5 h-3.5" /> Gỡ nội dung
        </button>
      )}
      <button disabled={busy} onClick={() => onDecide('resolved', false)} className="btn-secondary btn-sm">
        <Check className="w-3.5 h-3.5" /> Xác nhận
      </button>
      <button disabled={busy} onClick={() => onDecide('dismissed', false)} className="btn-secondary btn-sm">
        <X className="w-3.5 h-3.5" /> Bỏ qua
      </button>
      {isUserReport && (
        <Link to="/admin/users" className="btn-secondary btn-sm">
          Mở trang người dùng để khoá
        </Link>
      )}
    </div>
  );
};

interface HandledResultProps {
  report: AdminReport;
}

/** Kết quả của một báo cáo đã xử lý: ai xử lý, lúc nào, ghi chú gì. */
const HandledResult: React.FC<HandledResultProps> = ({ report }) => (
  <p className="mt-3 pt-3 border-t border-slate-100 text-xs text-slate-500 flex items-center gap-1.5">
    {report.status === 'resolved' ? <CheckCircle2 className="w-4 h-4 text-emerald-500" /> : <XCircle className="w-4 h-4 text-slate-400" />}
    {report.handledBy?.name ?? 'Quản trị viên đã xoá'} · {timeAgo(report.handledAt)}
    {report.resolutionNote && <span className="text-slate-600"> · “{report.resolutionNote}”</span>}
  </p>
);

interface ReportCardProps {
  report: AdminReport;
  busy: boolean;
  onDecide: (status: 'resolved' | 'dismissed', removeContent: boolean) => void;
}

export const ReportCard: React.FC<ReportCardProps> = ({ report, busy, onDecide }) => {
  const link = targetLink(report);
  const targetLabel = REPORT_TARGET_LABELS[report.targetType];
  return (
    <article className="card p-4" aria-label={`Báo cáo ${targetLabel}: ${report.targetName}`}>
      <div className="flex flex-wrap items-center gap-2 mb-2">
        <Pill tone="blue">{targetLabel}</Pill>
        <Pill tone="red">{REPORT_REASON_LABELS[report.reason]}</Pill>
        {STATUS_PILL[report.status]}
        <span className="text-xs text-slate-400 ml-auto">{timeAgo(report.createdAt)}</span>
      </div>
      <p className="text-slate-800 font-medium break-words">{report.targetName || '(không có tên)'}</p>
      {report.description && <p className="text-sm text-slate-600 mt-1 break-words whitespace-pre-line">“{report.description}”</p>}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          Người báo cáo: <Person person={report.reporter} />
        </div>
        {link && (
          <Link to={link} className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:underline">
            Xem nội dung <ExternalLink className="w-3.5 h-3.5" />
          </Link>
        )}
      </div>

      {report.status === 'pending' ? <PendingActions report={report} busy={busy} onDecide={onDecide} /> : <HandledResult report={report} />}
    </article>
  );
};
