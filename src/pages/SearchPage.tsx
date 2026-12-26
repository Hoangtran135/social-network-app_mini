import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Search } from 'lucide-react';
import { useSocial } from '../context/SocialContext';
import { Post } from '../types';
import { EventResult, GroupResult, PageResult, PersonResult } from '../components/search/SearchResultItems';
import { SearchFilters } from '../components/search/SearchFilters';
import { EMPTY_POST_FILTERS, PostFilterValues, SEARCH_TABS, SearchTab, hasPostFilters } from '../components/search/searchOptions';
import { useSearchResults } from '../components/search/useSearchResults';
import { PostCard } from '../components/post/PostCard';
import { EmptyState, ErrorState, ListSkeleton, LoadMoreButton } from '../components/ui';

// Trang kết quả tìm kiếm (/search?q=&tab=&recent=&seen=&year=&from=&location=), bố cục giống Facebook:
//   - cột trái: chọn loại kết quả (Tất cả, Bài viết, Mọi người, Video, Trang, Nhóm, Sự kiện) + bộ lọc bài viết;
//   - cột phải: kết quả. Bài viết / video hiện bằng thẻ bài đầy đủ (thả cảm xúc, bình luận ngay tại chỗ).
// Kết quả đã lọc theo quyền xem và xếp theo quan hệ (bạn bè, nhóm / trang của bạn...). Mọi lựa chọn nằm trên URL để chia sẻ / quay lại được.

interface SectionProps {
  title: string;
  onSeeAll?: () => void; // tab "Tất cả": nút "Xem tất cả" chuyển sang tab của loại này
  children: React.ReactNode;
}

const Section: React.FC<SectionProps> = ({ title, onSeeAll, children }) => (
  <section className="card overflow-hidden mb-5" aria-label={title}>
    <div className="px-4 pt-4 pb-1 flex items-center justify-between gap-3">
      <h2 className="section-title">{title}</h2>
      {onSeeAll && (
        <button type="button" onClick={onSeeAll} className="text-sm font-semibold text-blue-600 hover:underline">
          Xem tất cả
        </button>
      )}
    </div>
    <div className="divide-y divide-slate-100">{children}</div>
  </section>
);

/** Đọc bộ lọc bài viết từ URL. */
function filtersFromParams(params: URLSearchParams): PostFilterValues {
  return {
    recent: params.get('recent') === '1',
    seen: params.get('seen') === '1',
    year: params.get('year') || '',
    from: params.get('from') || '',
    location: params.get('location') || '',
  };
}

/** Tham số URL cho một lựa chọn: bỏ những gì đang để mặc định cho URL gọn. */
function paramsFor(query: string, tab: SearchTab, filters: PostFilterValues) {
  const next: Record<string, string> = { q: query };
  if (tab !== 'all') next.tab = tab;
  if (tab === 'posts' || tab === 'videos') {
    if (filters.recent) next.recent = '1';
    if (filters.seen) next.seen = '1';
    if (filters.year) next.year = filters.year;
    if (filters.from) next.from = filters.from;
    if (filters.location) next.location = filters.location;
  }
  return next;
}

interface PostCardsProps {
  ids: string[];
}

/** Thẻ bài đầy đủ cho các bài trong kết quả, đúng thứ tự kết quả. Bài đã bị xoá / ẩn (không còn trong danh sách chung) thì bỏ qua. */
const PostCards: React.FC<PostCardsProps> = ({ ids }) => {
  const { posts } = useSocial();
  const shown = ids.map((id) => posts.find((post) => post.id === id)).filter((post): post is Post => !!post);
  return (
    <div className="space-y-4 mb-5">
      {shown.map((post) => (
        <PostCard key={post.id} post={post} />
      ))}
    </div>
  );
};

export const SearchPage: React.FC = () => {
  const [params, setParams] = useSearchParams();
  const query = (params.get('q') || '').trim();
  const tab = SEARCH_TABS.find((t) => t.key === params.get('tab'))?.key ?? 'all';
  const filters = filtersFromParams(params);
  const { results, failed, refreshing, hasMore, loadingMore, loadMore, retry } = useSearchResults(query, tab, filters);

  const goTo = (nextTab: SearchTab) => setParams(paramsFor(query, nextTab, EMPTY_POST_FILTERS));
  // Đổi bộ lọc thì THAY mục lịch sử hiện tại (replace): bấm Quay lại không phải lùi qua từng lần bật / tắt bộ lọc
  const setFilters = (next: PostFilterValues) => setParams(paramsFor(query, tab, next), { replace: true });
  const isAll = tab === 'all';
  const seeAll = (target: SearchTab) => (isAll ? () => goTo(target) : undefined);

  const total = results
    ? results.people.length + results.groups.length + results.pages.length + results.posts.length + results.videos.length + results.events.length
    : 0;
  // Chưa có gì để hiện: chưa có kết quả, hoặc đang tải bộ lọc mới mà kết quả cũ trống (đừng vội báo "Không tìm thấy")
  const waiting = !results || (refreshing && total === 0);
  const show = (t: SearchTab) => isAll || tab === t;
  const filtered = (tab === 'posts' || tab === 'videos') && hasPostFilters(filters);

  // MainLayout bỏ 2 thanh bên ở trang này. Dùng lại lưới .layout-grid: bộ lọc nằm đúng chỗ menu trái (thẳng hàng với logo),
  // kết quả ở cột giữa như bảng tin, cột phải để trống.
  return (
    <div className="layout-grid w-full">
      <SearchFilters tab={tab} filters={filters} onTab={goTo} onFilters={setFilters} />

      <div className="min-w-0 w-full max-w-2xl mx-auto">
        <h1 className="page-title mb-4 break-words">{query ? `Kết quả cho "${query}"` : 'Tìm kiếm'}</h1>

        {!query && (
          <EmptyState
            icon={Search}
            title="Nhập từ khoá để tìm kiếm"
            description="Gõ tên người, nhóm, trang, sự kiện hoặc nội dung bài viết vào ô tìm kiếm phía trên."
          />
        )}
        {query && failed && <ErrorState title="Không tải được kết quả" onRetry={retry} />}
        {query && !failed && waiting && <ListSkeleton count={4} />}
        {!waiting && total === 0 && (
          <EmptyState
            icon={Search}
            title={`Không tìm thấy kết quả cho "${query}"`}
            description={filtered ? 'Thử bỏ bớt bộ lọc hoặc dùng từ khoá khác.' : 'Thử từ khoá khác hoặc kiểm tra chính tả.'}
          />
        )}

        {results && total > 0 && (
          // Đang tải bộ lọc mới: làm mờ kết quả cũ thay vì xoá đi (đỡ nháy, đỡ nhảy trang)
          <div aria-busy={refreshing} className={refreshing ? 'opacity-60 pointer-events-none transition-opacity' : 'transition-opacity'}>
            {show('people') && results.people.length > 0 && (
              <Section title="Mọi người" onSeeAll={seeAll('people')}>
                {results.people.map((r) => (
                  <PersonResult key={r.user.id} user={r.user} reasons={r.reasons} />
                ))}
              </Section>
            )}
            {show('posts') && results.posts.length > 0 && (
              <>
                {isAll && (
                  <div className="flex items-center justify-between mb-3 px-1">
                    <h2 className="section-title">Bài viết</h2>
                    <button type="button" onClick={() => goTo('posts')} className="text-sm font-semibold text-blue-600 hover:underline">
                      Xem tất cả
                    </button>
                  </div>
                )}
                <PostCards ids={results.posts.map((r) => r.post.id)} />
              </>
            )}
            {tab === 'videos' && <PostCards ids={results.videos.map((r) => r.post.id)} />}
            {show('events') && results.events.length > 0 && (
              <Section title="Sự kiện" onSeeAll={seeAll('events')}>
                {results.events.map((r) => (
                  <EventResult key={r.event.id} {...r} />
                ))}
              </Section>
            )}
            {show('groups') && results.groups.length > 0 && (
              <Section title="Nhóm" onSeeAll={seeAll('groups')}>
                {results.groups.map((r) => (
                  <GroupResult key={r.group.id} group={r.group} reasons={r.reasons} />
                ))}
              </Section>
            )}
            {show('pages') && results.pages.length > 0 && (
              <Section title="Trang" onSeeAll={seeAll('pages')}>
                {results.pages.map((r) => (
                  <PageResult key={r.page.id} page={r.page} reasons={r.reasons} />
                ))}
              </Section>
            )}
            {hasMore && (
              <LoadMoreButton loading={loadingMore} onClick={loadMore}>
                Xem thêm kết quả
              </LoadMoreButton>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
