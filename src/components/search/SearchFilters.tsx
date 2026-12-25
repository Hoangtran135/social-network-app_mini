import React from 'react';
import { EMPTY_POST_FILTERS, hasPostFilters, PostFilterValues, SEARCH_TABS, SearchTab } from './searchOptions';

// Cột bộ lọc bên trái trang kết quả tìm kiếm (giống Facebook): chọn loại kết quả; ở Bài viết / Video có thêm bộ lọc con
// (mới đây, đã xem, năm đăng, bài của ai, vị trí được gắn thẻ). Trên điện thoại cột này nằm trên cùng, các loại xếp ngang.

const SOURCES = [
  { value: '', label: 'Bất kỳ ai' },
  { value: 'me', label: 'Bạn' },
  { value: 'friends', label: 'Bạn bè' },
  { value: 'communities', label: 'Nhóm và Trang của bạn' },
  { value: 'public', label: 'Bài viết công khai' },
];

const LOCATIONS = ['Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ', 'Huế', 'Hội An', 'Đà Lạt', 'Nha Trang', 'Sa Pa', 'Hạ Long', 'Phú Quốc'];

/** 6 năm gần nhất, mới trước. */
function recentYears(now = new Date()) {
  const thisYear = now.getFullYear();
  return [0, 1, 2, 3, 4, 5].map((back) => String(thisYear - back));
}

interface SwitchRowProps {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}

/** Một dòng có công tắc bật / tắt. */
const SwitchRow: React.FC<SwitchRowProps> = ({ label, checked, onChange }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className="w-full flex items-center justify-between gap-3 px-2 py-2 rounded-lg text-sm font-medium text-slate-700 hover:bg-slate-50"
  >
    {label}
    <span className={`w-9 h-5 rounded-full p-0.5 transition-colors ${checked ? 'bg-blue-600' : 'bg-slate-300'}`}>
      <span className={`block size-4 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-4' : ''}`} />
    </span>
  </button>
);

interface SelectRowProps {
  id: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

/** Một dòng có ô chọn. */
const SelectRow: React.FC<SelectRowProps> = ({ id, label, value, options, onChange }) => (
  <div className="px-2 py-1.5">
    <label htmlFor={id} className="block text-xs font-semibold text-slate-500 mb-1">
      {label}
    </label>
    <select id={id} value={value} onChange={(e) => onChange(e.target.value)} className="input !py-1.5 text-sm">
      {options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  </div>
);

interface SearchFiltersProps {
  tab: SearchTab;
  filters: PostFilterValues;
  onTab: (tab: SearchTab) => void;
  onFilters: (filters: PostFilterValues) => void;
}

export const SearchFilters: React.FC<SearchFiltersProps> = ({ tab, filters, onTab, onFilters }) => {
  const showPostFilters = tab === 'posts' || tab === 'videos';
  /** Đổi một bộ lọc, giữ nguyên các bộ lọc khác. */
  const set = <K extends keyof PostFilterValues>(key: K, value: PostFilterValues[K]) => onFilters({ ...filters, [key]: value });

  return (
    <aside className="card p-3 min-w-0 lg:sticky lg:top-20" aria-label="Bộ lọc tìm kiếm">
      <h2 className="hidden lg:block px-2 pb-2 text-lg font-bold text-slate-900">Kết quả tìm kiếm</h2>
      <p className="hidden lg:block px-2 pb-1 text-xs font-semibold text-slate-500">Bộ lọc</p>
      <div className="flex lg:flex-col gap-1 overflow-x-auto no-scrollbar" role="group" aria-label="Loại kết quả">
        {SEARCH_TABS.map(({ key, label, icon: Icon }) => {
          const active = tab === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onTab(key)}
              aria-pressed={active}
              className={`shrink-0 flex items-center gap-3 px-2 py-1.5 rounded-xl text-sm font-semibold text-left transition-colors ${
                active ? 'bg-blue-50 text-blue-700' : 'text-slate-700 hover:bg-slate-50'
              }`}
            >
              <span className={`size-8 rounded-full flex items-center justify-center ${active ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'}`}>
                <Icon className="w-4 h-4" />
              </span>
              {label}
            </button>
          );
        })}
      </div>

      {showPostFilters && (
        <div className="mt-2 pt-2 border-t border-slate-100" role="group" aria-label="Bộ lọc bài viết">
          <SwitchRow label="Bài viết mới đây" checked={filters.recent} onChange={(checked) => set('recent', checked)} />
          <SwitchRow label="Bài viết bạn đã xem" checked={filters.seen} onChange={(checked) => set('seen', checked)} />
          <div className="grid sm:grid-cols-3 lg:grid-cols-1">
            <SelectRow
              id="search-year"
              label="Ngày đăng"
              value={filters.year}
              options={[{ value: '', label: 'Ngày bất kỳ' }, ...recentYears().map((year) => ({ value: year, label: `Năm ${year}` }))]}
              onChange={(year) => set('year', year)}
            />
            <SelectRow id="search-from" label="Bài viết từ" value={filters.from} options={SOURCES} onChange={(from) => set('from', from)} />
            <SelectRow
              id="search-location"
              label="Vị trí được gắn thẻ"
              value={filters.location}
              options={[{ value: '', label: 'Bất kỳ đâu' }, ...LOCATIONS.map((city) => ({ value: city, label: city }))]}
              onChange={(location) => set('location', location)}
            />
          </div>
          {hasPostFilters(filters) && (
            <button type="button" onClick={() => onFilters(EMPTY_POST_FILTERS)} className="mt-1 mx-2 text-sm font-semibold text-blue-600 hover:underline">
              Xoá bộ lọc
            </button>
          )}
        </div>
      )}
    </aside>
  );
};
