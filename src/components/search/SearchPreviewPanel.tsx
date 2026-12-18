import React from 'react';
import { Link } from 'react-router-dom';
import { Loader2, SearchX } from 'lucide-react';
import { SearchResults } from '../../types';
import { parseTagQuery } from '../../utils/hashtag';
import { GroupResult, PageResult, PersonResult, PostResult } from './SearchResultItems';

/** Mỗi loại chỉ xem trước vài kết quả đầu; muốn xem hết thì bấm "Xem tất cả". */
const PREVIEW_COUNT = { people: 4, groups: 2, pages: 2, posts: 3 };

interface SectionTitleProps {
  children: React.ReactNode;
}

const SectionTitle: React.FC<SectionTitleProps> = ({ children }) => (
  <p className="px-4 pt-2 pb-1 text-[11px] font-bold uppercase tracking-wider text-slate-400">{children}</p>
);

interface SearchPreviewPanelProps {
  query: string;
  results: SearchResults | null;
  loading: boolean;
  onPick: () => void; // bấm vào một kết quả
  onSeeAll: () => void; // bấm "Xem tất cả kết quả"
}

/** Bảng gợi ý dưới ô tìm kiếm: lối tắt hashtag, mọi người, nhóm, trang, bài viết và link "Xem tất cả". */
export const SearchPreviewPanel: React.FC<SearchPreviewPanelProps> = ({ query, results, loading, onPick, onSeeAll }) => {
  const trimmed = query.trim();
  const tagQuery = parseTagQuery(query); // gõ "#vui" → gợi ý xem bài theo hashtag
  const hasAny =
    !!results && (results.people.length > 0 || results.groups.length > 0 || results.pages.length > 0 || results.posts.length > 0);
  const isEmpty = !!results && !loading && !hasAny;

  return (
    <>
      {tagQuery && (
        <Link
          to={`/hashtag/${encodeURIComponent(tagQuery)}`}
          onClick={onPick}
          className="flex items-center gap-3 px-4 py-2.5 hover:bg-slate-50 text-sm font-semibold text-blue-600"
        >
          <span className="w-10 h-10 rounded-full bg-blue-50 flex items-center justify-center text-lg">#</span>
          Xem bài viết có #{tagQuery}
        </Link>
      )}
      {loading && results === null && (
        <p className="flex items-center justify-center gap-2 p-5 text-sm text-slate-400">
          <Loader2 className="w-4 h-4 animate-spin" /> Đang tìm...
        </p>
      )}
      {isEmpty && (
        <p className="flex flex-col items-center gap-1 p-6 text-sm text-slate-400">
          <SearchX className="w-7 h-7" /> Không tìm thấy "{trimmed}"
        </p>
      )}

      {!!results?.people.length && <SectionTitle>Mọi người</SectionTitle>}
      {results?.people.slice(0, PREVIEW_COUNT.people).map((item) => (
        <PersonResult key={item.user.id} user={item.user} reasons={item.reasons} onClick={onPick} dense />
      ))}
      {!!results?.groups.length && <SectionTitle>Nhóm</SectionTitle>}
      {results?.groups.slice(0, PREVIEW_COUNT.groups).map((item) => (
        <GroupResult key={item.group.id} group={item.group} reasons={item.reasons} onClick={onPick} dense />
      ))}
      {!!results?.pages.length && <SectionTitle>Trang</SectionTitle>}
      {results?.pages.slice(0, PREVIEW_COUNT.pages).map((item) => (
        <PageResult key={item.page.id} page={item.page} reasons={item.reasons} onClick={onPick} dense />
      ))}
      {!!results?.posts.length && <SectionTitle>Bài viết</SectionTitle>}
      {results?.posts.slice(0, PREVIEW_COUNT.posts).map((item) => (
        <PostResult key={item.post.id} post={item.post} reasons={item.reasons} query={trimmed} onClick={onPick} dense />
      ))}

      {!!results && !isEmpty && (
        <Link
          to={`/search?q=${encodeURIComponent(trimmed)}`}
          onClick={onSeeAll}
          className="block mt-1 px-4 py-2.5 border-t border-slate-100 text-center text-sm font-semibold text-blue-600 hover:bg-slate-50"
        >
          Xem tất cả kết quả cho "{trimmed}"
        </Link>
      )}
    </>
  );
};
