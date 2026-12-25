import { CalendarDays, Clapperboard, FileText, Flag, Search, Users, UsersRound, LucideIcon } from 'lucide-react';

// Các loại kết quả và bộ lọc bài viết của trang tìm kiếm (dùng ở SearchFilters.tsx, useSearchResults.ts và pages/SearchPage.tsx).

export type SearchTab = 'all' | 'posts' | 'people' | 'videos' | 'pages' | 'groups' | 'events';

/** Bộ lọc bài viết; chuỗi rỗng = không lọc. Tên khoá trùng tên tham số trên URL và API. */
export interface PostFilterValues {
  recent: boolean;
  seen: boolean;
  year: string;
  from: string;
  location: string;
}

export const EMPTY_POST_FILTERS: PostFilterValues = { recent: false, seen: false, year: '', from: '', location: '' };

export const SEARCH_TABS: { key: SearchTab; label: string; icon: LucideIcon }[] = [
  { key: 'all', label: 'Tất cả', icon: Search },
  { key: 'posts', label: 'Bài viết', icon: FileText },
  { key: 'people', label: 'Mọi người', icon: Users },
  { key: 'videos', label: 'Video', icon: Clapperboard },
  { key: 'pages', label: 'Trang', icon: Flag },
  { key: 'groups', label: 'Nhóm', icon: UsersRound },
  { key: 'events', label: 'Sự kiện', icon: CalendarDays },
];

/** Có bộ lọc bài viết nào đang bật không. */
export function hasPostFilters(filters: PostFilterValues) {
  return filters.recent || filters.seen || !!filters.year || !!filters.from || !!filters.location;
}
