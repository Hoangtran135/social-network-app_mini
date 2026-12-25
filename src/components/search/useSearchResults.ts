import { useEffect, useState } from 'react';
import { api } from '../../utils/api';
import { useSocial } from '../../context/SocialContext';
import { SearchResults } from '../../types';
import { PostFilterValues, SearchTab } from './searchOptions';

// Tải kết quả cho trang tìm kiếm. Tab "Tất cả": mỗi loại vài kết quả, không tải thêm.
// Chọn một loại: 20 kết quả mỗi lần, bấm "Xem thêm kết quả" để tải tiếp.
// Bài viết / video tải về được đưa vào danh sách bài chung (rememberPosts) để thẻ bài tự cập nhật khi thả cảm xúc, sửa, xoá.

const PAGE_SIZE = 20;

/** Phần query string của bộ lọc bài viết (chỉ gửi khi đang ở tab Bài viết / Video). */
export function filterQuery(tab: SearchTab, filters: PostFilterValues) {
  if (tab !== 'posts' && tab !== 'videos') return '';
  const params = new URLSearchParams();
  if (filters.recent) params.set('recent', '1');
  if (filters.seen) params.set('seen', '1');
  if (filters.year) params.set('year', filters.year);
  if (filters.from) params.set('from', filters.from);
  if (filters.location) params.set('location', filters.location);
  const text = params.toString();
  return text ? `&${text}` : '';
}

/** Nối kết quả trang sau vào kết quả đang có. */
function appendResults(current: SearchResults, next: SearchResults): SearchResults {
  return {
    query: current.query,
    people: [...current.people, ...next.people],
    groups: [...current.groups, ...next.groups],
    pages: [...current.pages, ...next.pages],
    posts: [...current.posts, ...next.posts],
    videos: [...current.videos, ...next.videos],
    events: [...current.events, ...next.events],
  };
}

export function useSearchResults(query: string, tab: SearchTab, filters: PostFilterValues) {
  const { rememberPosts, showToast } = useSocial();
  const [results, setResults] = useState<SearchResults | null>(null);
  const [failed, setFailed] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const filterText = filterQuery(tab, filters);

  /** Đường dẫn API cho một trang kết quả. */
  const pathFor = (skip: number) => {
    const paging = tab === 'all' ? '' : `&limit=${PAGE_SIZE}&skip=${skip}`;
    return `/search?q=${encodeURIComponent(query)}&type=${tab}${filterText}${paging}`;
  };

  /** Ghi nhận một trang kết quả: lưu bài vào danh sách chung, xem còn trang sau không. */
  const receive = (data: SearchResults) => {
    rememberPosts([...data.posts.map((r) => r.post), ...data.videos.map((r) => r.post)]);
    const listOfTab = tab === 'all' ? [] : data[tab];
    setHasMore(listOfTab.length === PAGE_SIZE);
  };

  useEffect(() => {
    setResults(null);
    setFailed(false);
    setHasMore(false);
    if (!query) return;
    let stale = false;
    const search = async () => {
      try {
        const data = await api.get<SearchResults>(pathFor(0));
        if (stale) return;
        receive(data);
        setResults(data);
      } catch {
        if (!stale) setFailed(true);
      }
    };
    search();
    return () => {
      stale = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pathFor / receive được tạo mới mỗi lần render; đã theo dõi đủ các giá trị chúng dùng
  }, [query, tab, filterText, reloadKey]);

  const loadMore = async () => {
    if (!results) return;
    const shown = tab === 'all' ? 0 : results[tab].length;
    setLoadingMore(true);
    try {
      const data = await api.get<SearchResults>(pathFor(shown));
      receive(data);
      setResults(appendResults(results, data));
    } catch {
      showToast('Không tải thêm được kết quả. Bạn thử lại nhé.', 'error'); // giữ nguyên kết quả đang có, nút vẫn còn để thử lại
    }
    setLoadingMore(false);
  };

  return { results, failed, hasMore, loadingMore, loadMore, retry: () => setReloadKey((key) => key + 1) };
}
