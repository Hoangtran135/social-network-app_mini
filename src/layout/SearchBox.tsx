import React, { useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useClickOutside } from '../hooks/useClickOutside';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { RecentSearches } from '../components/search/RecentSearches';
import { SearchPreviewPanel } from '../components/search/SearchPreviewPanel';
import { useSearchPreview } from '../components/search/useSearchPreview';
import { addRecentSearch, clearRecentSearches, loadRecentSearches, removeRecentSearch } from '../utils/recentSearches';

// Ô tìm kiếm trên Navbar: gõ để thấy gợi ý NGƯỜI, NHÓM, TRANG và BÀI VIẾT cùng lúc (gọi GET /api/search), kết quả đã lọc theo quyền xem
// và ưu tiên những gì liên quan tới bạn bè / thứ mình đã theo dõi. Bấm Enter hoặc "Xem tất cả" để sang trang /search.
// Bấm vào ô tìm kiếm khi chưa gõ gì → hiện "Tìm kiếm gần đây" (lưu trên trình duyệt, xem utils/recentSearches.ts).
// Màn hình lớn: ô nhập luôn hiện. Điện thoại: chỉ hiện nút kính lúp, bấm vào thì thanh tìm kiếm phủ lên Navbar.

const PANEL_CLASS =
  'animate-pop max-sm:fixed max-sm:inset-x-2 max-sm:top-[4.25rem] sm:absolute sm:top-full sm:left-0 sm:mt-2 sm:w-[24rem] bg-white rounded-2xl shadow-2xl border border-slate-200 py-2 z-50 max-h-[calc(100dvh-5.5rem)] overflow-y-auto';
// Điện thoại: thanh tìm kiếm mở thì phủ kín phần trên màn hình; đóng thì ẩn (chỉ còn nút kính lúp)
const MOBILE_OPEN_BAR = 'max-sm:fixed max-sm:inset-x-0 max-sm:top-0 max-sm:h-16 max-sm:px-3 max-sm:bg-white max-sm:z-50 max-sm:flex max-sm:items-center max-sm:gap-2';
const MOBILE_CLOSED_BAR = 'max-sm:hidden';

export const SearchBox: React.FC = () => {
  const navigate = useNavigate();
  const { currentUser } = useAuth();
  const userId = currentUser ? currentUser.id : 'guest';
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false); // bảng kết quả / lịch sử đang mở
  const [mobileOpen, setMobileOpen] = useState(false); // điện thoại: thanh tìm kiếm đang mở
  const [recent, setRecent] = useState(() => loadRecentSearches(userId)); // lịch sử tìm kiếm gần đây
  const inputRef = useRef<HTMLInputElement>(null);
  const boxRef = useClickOutside(() => setOpen(false));
  const { results, loading } = useSearchPreview(query);
  const trimmed = query.trim();

  const close = () => {
    setOpen(false);
    setMobileOpen(false);
  };
  useEscapeKey(close);

  /** Đóng bảng kết quả và xoá ô nhập (sau khi chọn một kết quả). */
  const pick = () => {
    close();
    setQuery('');
  };

  /** Ghi từ khoá vào lịch sử tìm kiếm gần đây. */
  const remember = (text: string) => setRecent(addRecentSearch(userId, text));

  /** Ghi lịch sử rồi sang trang kết quả đầy đủ /search. */
  const searchFor = (text: string) => {
    remember(text);
    navigate(`/search?q=${encodeURIComponent(text)}`);
    pick();
  };

  const openOnPhone = () => {
    setMobileOpen(true);
    setOpen(true);
    setTimeout(() => inputRef.current?.focus(), 0); // đợi ô nhập hiện ra rồi mới đặt con trỏ vào
  };

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (trimmed) searchFor(trimmed);
  };

  const clearQuery = () => {
    setQuery('');
    inputRef.current?.focus();
  };

  const clearAllRecent = () => {
    clearRecentSearches(userId);
    setRecent([]);
  };

  const showResults = open && trimmed.length > 0;
  const showRecent = open && trimmed.length === 0 && recent.length > 0;

  return (
    <div ref={boxRef} className="min-w-0">
      {/* Điện thoại: nút kính lúp */}
      <button onClick={openOnPhone} aria-label="Tìm kiếm" className="sm:hidden icon-btn">
        <Search className="w-5 h-5" />
      </button>

      <div className={`${mobileOpen ? MOBILE_OPEN_BAR : MOBILE_CLOSED_BAR} sm:relative sm:w-44 md:w-56 lg:w-64 2xl:w-72`}>
        <form role="search" onSubmit={submit} className="relative flex-1">
          <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setOpen(true);
            }}
            onFocus={() => setOpen(true)}
            type="search"
            enterKeyHint="search"
            autoComplete="off"
            placeholder="Tìm kiếm trên SocialNet..."
            aria-label="Tìm kiếm trên SocialNet"
            className="w-full h-10 pl-10 pr-9 text-sm bg-slate-100 rounded-full focus:outline-none focus:bg-white focus:ring-2 focus:ring-blue-500/30 [&::-webkit-search-cancel-button]:hidden"
          />
          {query && (
            <button
              type="button"
              aria-label="Xoá"
              onClick={clearQuery}
              className="absolute right-2 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-600"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </form>
        <button onClick={close} className="sm:hidden px-2 py-2 text-sm font-semibold text-blue-600">
          Huỷ
        </button>

        {showRecent && (
          <div className={PANEL_CLASS}>
            <RecentSearches
              items={recent}
              onSearch={searchFor}
              onRemove={(text) => setRecent(removeRecentSearch(userId, text))}
              onClearAll={clearAllRecent}
            />
          </div>
        )}

        {showResults && (
          <div className={PANEL_CLASS}>
            <SearchPreviewPanel
              query={query}
              results={results}
              loading={loading}
              onPick={pick}
              onSeeAll={() => {
                remember(trimmed);
                pick();
              }}
            />
          </div>
        )}
      </div>
    </div>
  );
};
