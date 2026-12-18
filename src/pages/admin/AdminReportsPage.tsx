import React, { useState } from 'react';
import { Flag, CheckCircle2 } from 'lucide-react';
import { api } from '../../utils/api';
import { AdminReport } from '../../types';
import { useAdminList } from '../../hooks/useAdminList';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useManageAction } from '../../hooks/useManageAction';
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from '../../components/ui';
import { AdminToolbar } from '../../components/admin/AdminUi';
import { ReportCard } from '../../components/admin/ReportCard';
import { ReasonDialog } from '../../components/admin/ReasonDialog';

// Báo cáo vi phạm (/admin/reports): người dùng báo cáo bài viết / bình luận / người dùng / nhóm / trang.
// Quản trị viên: "Gỡ nội dung" (xác nhận + xoá nội dung), "Xác nhận" (vi phạm nhưng giữ lại, vd đã nhắc nhở) hoặc "Bỏ qua" (không vi phạm).

const FILTERS = [
  { key: 'pending', label: 'Chờ xử lý' },
  { key: 'resolved', label: 'Đã xử lý' },
  { key: 'dismissed', label: 'Đã bỏ qua' },
  { key: 'all', label: 'Tất cả' },
];

/** Cách xử lý đang chọn cho một báo cáo (mở hộp thoại ghi chú). */
type Decision = { report: AdminReport; status: 'resolved' | 'dismissed'; removeContent: boolean };

const DECISION_TEXT = {
  remove: {
    title: 'Gỡ nội dung vi phạm',
    submit: 'Gỡ nội dung',
    description: 'Nội dung bị xoá vĩnh viễn, mọi báo cáo đang chờ về nội dung này cũng được đóng và chủ nội dung sẽ nhận thông báo.',
  },
  resolve: {
    title: 'Xác nhận báo cáo',
    submit: 'Xác nhận',
    description: 'Ghi nhận báo cáo là đúng nhưng giữ lại nội dung. Người báo cáo sẽ nhận thông báo.',
  },
  dismiss: {
    title: 'Bỏ qua báo cáo',
    submit: 'Bỏ qua',
    description: 'Không phát hiện vi phạm. Người báo cáo sẽ nhận thông báo.',
  },
};

/** Câu báo sau khi xử lý xong, theo từng loại quyết định. */
const DONE_TOAST = { remove: 'Đã gỡ nội dung và xử lý báo cáo', resolve: 'Đã xác nhận báo cáo', dismiss: 'Đã bỏ qua báo cáo' };

/** Loại quyết định: gỡ nội dung / xác nhận (giữ nội dung) / bỏ qua. */
function decisionKind(decision: Decision): keyof typeof DECISION_TEXT {
  if (decision.removeContent) return 'remove';
  if (decision.status === 'resolved') return 'resolve';
  return 'dismiss';
}

export const AdminReportsPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('pending');
  const [decision, setDecision] = useState<Decision | null>(null);
  const debouncedSearch = useDebouncedValue(search.trim()); // gõ xong một lúc mới tìm
  const statusFilter = filter === 'all' ? '' : filter; // "Tất cả" = không lọc theo trạng thái
  const list = useAdminList<AdminReport>('/admin/reports', 'reports', { q: debouncedSearch, status: statusFilter });
  const { act, busy } = useManageAction(list.reload);

  const submit = async (note: string) => {
    if (!decision) return;
    const { report, status, removeContent } = decision;
    const done = await act(() => api.patch(`/admin/reports/${report.id}`, { status, note, removeContent }), DONE_TOAST[decisionKind(decision)]);
    if (done) setDecision(null); // xử lý xong thì đóng hộp thoại; lỗi thì giữ lại để thử lại
  };
  const text = decision && DECISION_TEXT[decisionKind(decision)];

  return (
    <div>
      <PageHeader icon={Flag} title="Báo cáo vi phạm" subtitle={list.status === 'ready' ? `${list.total} báo cáo` : undefined} />
      <AdminToolbar
        search={search}
        onSearch={setSearch}
        placeholder="Tìm theo nội dung bị báo cáo, mô tả, người báo cáo..."
        filters={FILTERS}
        filter={filter}
        onFilter={setFilter}
      />

      {list.status === 'loading' && <ListSkeleton />}
      {list.status === 'error' && <ErrorState onRetry={() => list.reload()} />}
      {list.status === 'ready' && list.items.length === 0 && (
        <EmptyState
          icon={filter === 'pending' ? CheckCircle2 : Flag}
          title={filter === 'pending' ? 'Không có báo cáo nào đang chờ' : 'Không có báo cáo phù hợp'}
          description={filter === 'pending' ? 'Mọi báo cáo đã được xử lý.' : 'Thử đổi từ khoá hoặc bộ lọc.'}
        />
      )}
      {list.status === 'ready' && list.items.length > 0 && (
        <div className="space-y-3">
          {list.items.map((report) => (
            <ReportCard
              key={report.id}
              report={report}
              busy={busy}
              onDecide={(status, removeContent) => setDecision({ report, status, removeContent })}
            />
          ))}
          {list.hasMore && (
            <button onClick={() => list.loadMore()} disabled={list.loadingMore} className="btn-secondary mx-auto block">
              Xem thêm báo cáo
            </button>
          )}
        </div>
      )}

      {decision && text && (
        <ReasonDialog
          title={text.title}
          description={text.description}
          label="Ghi chú (không bắt buộc)"
          submitLabel={text.submit}
          danger={decision.removeContent}
          busy={busy}
          onSubmit={submit}
          onClose={() => setDecision(null)}
        />
      )}
    </div>
  );
};
