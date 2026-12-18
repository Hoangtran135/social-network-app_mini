import React from 'react';
import { AlertTriangle, Loader2, LucideIcon } from 'lucide-react';

interface PageHeaderProps {
  icon: LucideIcon;
  title: string;
  subtitle?: React.ReactNode;
  iconColor?: string;
  before?: React.ReactNode;
  children?: React.ReactNode;
}

/** Khung tiêu đề đầu trang: icon + tiêu đề + mô tả; children đặt bên phải (vd một nút). */
export const PageHeader: React.FC<PageHeaderProps> = ({ icon: Icon, title, subtitle, iconColor = 'bg-blue-50 text-blue-600', before, children }) => (
  <div className="card p-4 sm:p-5 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4">
    <div className="flex items-center gap-3 min-w-0">
      {before}
      <div className={`size-12 rounded-xl flex items-center justify-center shrink-0 ${iconColor}`}>
        <Icon className="w-6 h-6" />
      </div>
      <div className="min-w-0">
        <h1 className="page-title truncate">{title}</h1>
        {subtitle && <p className="text-xs text-slate-500">{subtitle}</p>}
      </div>
    </div>
    {children}
  </div>
);

interface EmptyStateProps {
  icon: LucideIcon;
  title: string;
  description?: string;
  children?: React.ReactNode;
}

/** Màn hình khi danh sách trống. */
export const EmptyState: React.FC<EmptyStateProps> = ({ icon: Icon, title, description, children }) => (
  <div className="card--empty">
    <div className="empty-icon">
      <Icon className="w-8 h-8" />
    </div>
    <h3 className="section-title">{title}</h3>
    {description && <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">{description}</p>}
    {children && <div className="mt-5">{children}</div>}
  </div>
);

interface ErrorStateProps {
  title?: string;
  description?: string;
  onRetry?: () => void;
}

/** Màn hình lỗi thân thiện khi tải dữ liệu thất bại, kèm nút "Thử lại". */
export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'Không tải được dữ liệu',
  description = 'Có thể mạng đang chập chờn hoặc máy chủ đang bận. Bạn thử lại nhé.',
  onRetry,
}) => (
  <div role="alert" className="card--empty">
    <div className="empty-icon !bg-rose-50 !text-rose-500">
      <AlertTriangle className="w-8 h-8" />
    </div>
    <h3 className="section-title">{title}</h3>
    <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">{description}</p>
    {onRetry && (
      <button onClick={onRetry} className="btn-primary mt-5">
        Thử lại
      </button>
    )}
  </div>
);

interface PageLoadingProps {
  text?: string;
}

/** Vòng xoay "đang tải" ở giữa vùng nội dung. */
export const PageLoading: React.FC<PageLoadingProps> = ({ text = 'Đang tải...' }) => (
  <div role="status" className="flex items-center justify-center gap-2 py-16 text-sm text-slate-400">
    <Loader2 className="w-5 h-5 animate-spin" /> {text}
  </div>
);
