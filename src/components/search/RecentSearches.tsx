import React from 'react';
import { Clock, X } from 'lucide-react';

// Danh sách "Tìm kiếm gần đây" hiện khi bấm vào ô tìm kiếm mà chưa gõ gì.
// Bấm một từ khoá → tìm lại; bấm dấu X → bỏ từ khoá đó; "Xoá tất cả" → xoá hết lịch sử.

interface Props {
  items: string[];
  onSearch: (text: string) => void;
  onRemove: (text: string) => void;
  onClearAll: () => void;
}

export const RecentSearches: React.FC<Props> = ({ items, onSearch, onRemove, onClearAll }) => (
  <div>
    <div className="flex items-center justify-between px-4 pt-2 pb-1">
      <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">Tìm kiếm gần đây</p>
      <button type="button" onClick={onClearAll} className="text-xs font-semibold text-blue-600 hover:underline">
        Xoá tất cả
      </button>
    </div>
    <ul aria-label="Tìm kiếm gần đây">
      {items.map((text) => (
        <li key={text} className="flex items-center pr-2 hover:bg-slate-50">
          <button type="button" onClick={() => onSearch(text)} className="flex-1 min-w-0 flex items-center gap-3 px-4 py-2 text-sm text-left text-slate-700">
            <Clock className="w-4 h-4 shrink-0 text-slate-400" />
            <span className="truncate">{text}</span>
          </button>
          <button
            type="button"
            onClick={() => onRemove(text)}
            aria-label={`Xoá "${text}" khỏi lịch sử`}
            className="p-1.5 rounded-full text-slate-400 hover:text-slate-600 hover:bg-slate-100"
          >
            <X className="w-4 h-4" />
          </button>
        </li>
      ))}
    </ul>
  </div>
);
