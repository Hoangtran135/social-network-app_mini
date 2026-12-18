import React, { useEffect, useRef } from 'react';
import { Loader2, LucideIcon } from 'lucide-react';
import { scrollTabIntoView } from '../../utils/scrollTab';

interface LoadMoreButtonProps {
  onClick: () => void;
  loading?: boolean;
  children: React.ReactNode;
}

/** Nút "Xem thêm ..." ở cuối danh sách: đang tải thì khoá lại và hiện vòng xoay (bấm đúp không tải hai lần). */
export const LoadMoreButton: React.FC<LoadMoreButtonProps> = ({
  onClick,
  loading = false,
  children,
}) => (
  <button type="button" onClick={onClick} disabled={loading} className="btn-secondary mx-auto my-4 flex items-center gap-2">
    {loading && <Loader2 className="w-4 h-4 animate-spin" />}
    {children}
  </button>
);

interface TabButtonProps {
  active: boolean;
  onClick: () => void;
  icon?: LucideIcon;
  children: React.ReactNode;
}

/** Nút tab / bộ lọc: đang chọn thì nền xanh; bấm vào thì thanh tab tự cuộn ngang cho thấy trọn nút (xem utils/scrollTab.ts). */
export const TabButton: React.FC<TabButtonProps> = ({
  active,
  onClick,
  icon: Icon,
  children,
}) => {
  const ref = useRef<HTMLButtonElement>(null);

  // Tab vừa được chọn mà đang bị khuất một phần → cuộn thanh tab cho thấy trọn
  useEffect(() => {
    if (active && ref.current) scrollTabIntoView(ref.current);
  }, [active]);

  const look = active ? 'btn-tab--active' : 'btn-tab';
  return (
    <button
      ref={ref}
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`${look} flex items-center gap-2 whitespace-nowrap shrink-0`}
    >
      {Icon && <Icon className="w-4 h-4" />}
      {children}
    </button>
  );
};

const CHIP_SELECTED = 'bg-blue-600 border-blue-600 text-white';
const CHIP_NORMAL =
  'bg-white border-slate-200 text-slate-700 hover:border-blue-300 disabled:opacity-40 disabled:hover:border-slate-200';

interface ChipButtonProps {
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}

/** Nút "viên thuốc" bật / tắt để chọn nhiều thứ (chủ đề, mục đích sử dụng...): đang chọn thì nền xanh chữ trắng. */
export const ChipButton: React.FC<ChipButtonProps> = ({ selected, disabled, onClick, children }) => {
  const look = selected ? CHIP_SELECTED : CHIP_NORMAL;
  return (
    <button
      type="button"
      aria-pressed={selected}
      disabled={disabled}
      onClick={onClick}
      className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${look}`}
    >
      {children}
    </button>
  );
};
