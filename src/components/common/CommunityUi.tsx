import React from 'react';
import { Lightbulb, Search, Star } from 'lucide-react';
import { TOPICS, topicById } from '../../utils/topics';
import { TabButton } from '../ui';

// Mảnh giao diện dùng chung cho trang Nhóm / Trang: bộ lọc chủ đề, nhãn chủ đề, lý do gợi ý, hiển thị sao, thanh tab + ô tìm kiếm.

interface TopicFilterBarProps {
  value: string;
  onChange: (id: string) => void;
}

/** Hàng nút lọc theo chủ đề ("Tất cả chủ đề" + 15 chủ đề), cuộn ngang trên điện thoại. value rỗng = tất cả. */
export const TopicFilterBar: React.FC<TopicFilterBarProps> = ({ value, onChange }) => (
  <div className="flex gap-1 overflow-x-auto no-scrollbar scroll-fade-x mb-5" role="group" aria-label="Lọc theo chủ đề">
    <TabButton active={value === ''} onClick={() => onChange('')}>
      Tất cả chủ đề
    </TabButton>
    {TOPICS.map((t) => (
      <TabButton key={t.id} active={value === t.id} onClick={() => onChange(value === t.id ? '' : t.id)}>
        {t.emoji} {t.label}
      </TabButton>
    ))}
  </div>
);

interface TopicBadgesProps {
  topics?: string[];
  limit?: number;
}

/** Các nhãn chủ đề nhỏ (tối đa `limit`). */
export const TopicBadges: React.FC<TopicBadgesProps> = ({ topics, limit = 3 }) =>
  topics?.length ? (
    <span className="inline-flex flex-wrap gap-1" aria-label="Chủ đề">
      {topics.slice(0, limit).map((id) => (
        <span key={id} className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-semibold">
          {topicById(id)?.emoji} {topicById(id)?.label ?? id}
        </span>
      ))}
    </span>
  ) : null;

interface ReasonLineProps {
  reasons?: string[];
}

/** Lý do gợi ý ("Cùng quan tâm: Du lịch · 2 bạn bè đã tham gia"). */
export const ReasonLine: React.FC<ReasonLineProps> = ({ reasons }) =>
  reasons?.length ? (
    <p className="mt-2 flex items-start gap-1.5 text-[11px] font-semibold text-amber-700">
      <Lightbulb className="w-3.5 h-3.5 shrink-0 mt-px" /> <span>{reasons.join(' · ')}</span>
    </p>
  ) : null;

/** Màu của ngôi sao thứ `i` (1..5) khi điểm là `value`: đầy, nửa sao (tô nhạt) hoặc rỗng. */
function starClass(value: number, i: number) {
  if (value >= i - 0.25) return 'fill-amber-400 text-amber-400';
  if (value >= i - 0.75) return 'fill-amber-200 text-amber-400';
  return 'text-slate-300';
}

interface StarsProps {
  value: number;
  className?: string;
}

/** Hiển thị điểm sao (0–5, làm tròn nửa sao) kèm số liệu. */
export const Stars: React.FC<StarsProps> = ({ value, className = 'w-4 h-4' }) => (
  <span className="inline-flex" role="img" aria-label={`${value} trên 5 sao`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <Star key={i} className={`${className} ${starClass(value, i)}`} />
    ))}
  </span>
);

/** Một tab của thanh công cụ: id gửi lên server (scope) và chữ hiển thị. */
export interface ScopeTab<S extends string> {
  id: S;
  label: string;
}

interface CommunityToolbarProps<S extends string> {
  tabs: ScopeTab<S>[];
  scope: S;
  onScopeChange: (scope: S) => void;
  query: string;
  onQueryChange: (query: string) => void;
  searchLabel: string; // vd "Tìm nhóm"
}

/**
 * Thanh công cụ của trang Nhóm / Trang: các tab bên trái, ô tìm theo tên bên phải.
 * Viết bằng `function` (không dùng React.FC) vì nhận kiểu tổng quát <S> cho danh sách tab.
 */
export function CommunityToolbar<S extends string>(props: CommunityToolbarProps<S>) {
  const { tabs, scope, onScopeChange, query, onQueryChange, searchLabel } = props;
  return (
    <div className="card p-2 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
      <div className="flex gap-1 overflow-x-auto no-scrollbar scroll-fade-x">
        {tabs.map((tab) => (
          <TabButton key={tab.id} active={scope === tab.id} onClick={() => onScopeChange(tab.id)}>
            {tab.label}
          </TabButton>
        ))}
      </div>
      <div className="relative sm:w-64">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => onQueryChange(e.target.value)}
          placeholder={`${searchLabel}...`}
          aria-label={searchLabel}
          className="w-full h-10 pl-10 pr-3 text-sm bg-slate-100 rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/30"
        />
      </div>
    </div>
  );
}
