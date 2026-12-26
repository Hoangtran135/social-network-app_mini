import { useEffect, useRef, useState } from 'react';
import { api } from '../../utils/api';
import { useSocial } from '../../context/SocialContext';
import { SearchResults } from '../../types';
import { PostFilterValues, SearchTab } from './searchOptions';

// Tải kết quả cho trang tìm kiếm. Tab "Tất cả": mỗi loại vài kết quả, không tải thêm.
// Chọn một loại: 20 kết quả mỗi lần, bấm "Xem thêm kết quả" để tải tiếp.
// Bài viết / video tải về được đưa vào danh sách bài chung (rememberPosts) để thẻ bài tự cập nhật khi thả cảm xúc, sửa, xoá.
//
// Tối ưu khi đổi bộ lọc / tab:
//  - đổi bộ lọc (cùng từ khoá, cùng tab): GIỮ kết quả cũ trên màn hình (làm mờ) trong lúc tải, không nháy khung xương;
//  - nhớ kết quả theo từng đường dẫn API trong 1 phút: quay lại tab / bộ lọc vừa xem thì hiện ngay, không gọi lại API;
//  - bỏ kết quả về muộn của lựa chọn cũ (người dùng đổi bộ lọc liên tục), kể cả khi đang "Xem thêm".

const PAGE_SIZE = 20;
const CACHE_MS = 60_000; // kết quả đã nhớ dùng lại được trong 1 phút, lâu hơn thì tải lại cho mới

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

/** Kết quả đang hiển thị, kèm từ khoá + tab của nó (để biết còn dùng tạm được khi đổi lựa chọn không). */
interface ShownResults {
  query: string;
  tab: SearchTab;
  data: SearchResults;
  hasMore: boolean;
  loadedAt: number; // lúc tải trang đầu, để biết kết quả đã nhớ còn mới không
}

export function useSearchResults(query: string, tab: SearchTab, filters: PostFilterValues) {
  const { rememberPosts, showToast } = useSocial();
  const [shown, setShown] = useState<ShownResults | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);
  const cache = useRef(new Map<string, ShownResults>()); // đường dẫn API trang đầu → kết quả đã tải
  const currentKey = useRef(''); // đường dẫn của lựa chọn đang xem, để bỏ kết quả về muộn
  const filterText = filterQuery(tab, filters);

  /** Đường dẫn API cho một trang kết quả. */
  const pathFor = (skip: number) => {
    const paging = tab === 'all' ? '' : `&limit=${PAGE_SIZE}&skip=${skip}`;
    return `/search?q=${encodeURIComponent(query)}&type=${tab}${filterText}${paging}`;
  };

  /** Còn trang sau không: trang vừa tải đủ PAGE_SIZE kết quả của loại đang xem. */
  const hasNextPage = (data: SearchResults) => tab !== 'all' && data[tab].length === PAGE_SIZE;

  /** Hiện một kết quả và nhớ lại cho lần sau. */
  const show = (key: string, next: ShownResults) => {
    cache.current.set(key, next);
    setShown(next);
  };

  useEffect(() => {
    const key = pathFor(0);
    currentKey.current = key;
    setFailed(false);
    setLoading(false);
    if (!query) {
      setShown(null);
      return;
    }
    const cached = cache.current.get(key);
    if (cached && Date.now() - cached.loadedAt < CACHE_MS) {
      setShown(cached);
      return;
    }
    // Khác từ khoá hoặc khác tab thì kết quả cũ không dùng tạm được → bỏ (trang hiện khung xương).
    // Cùng từ khoá + tab (chỉ đổi bộ lọc) thì giữ nguyên, trang làm mờ trong lúc chờ.
    setShown((current) => {
      if (current && current.query === query && current.tab === tab) return current;
      return null;
    });
    setLoading(true);
    const search = async () => {
      try {
        const data = await api.get<SearchResults>(key);
        if (currentKey.current !== key) return; // người dùng đã chọn cái khác
        rememberPosts([...data.posts.map((r) => r.post), ...data.videos.map((r) => r.post)]);
        show(key, { query, tab, data, hasMore: hasNextPage(data), loadedAt: Date.now() });
      } catch {
        if (currentKey.current === key) {
          setFailed(true);
          setShown(null); // không để kết quả của bộ lọc cũ lẫn với thông báo lỗi
        }
      }
      if (currentKey.current === key) setLoading(false);
    };
    search();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pathFor / hasNextPage / show được tạo mới mỗi lần render; đã theo dõi đủ các giá trị chúng dùng
  }, [query, tab, filterText, reloadKey]);

  const loadMore = async () => {
    if (!shown) return;
    const key = currentKey.current;
    const count = tab === 'all' ? 0 : shown.data[tab].length;
    setLoadingMore(true);
    try {
      const data = await api.get<SearchResults>(pathFor(count));
      if (currentKey.current === key) {
        rememberPosts([...data.posts.map((r) => r.post), ...data.videos.map((r) => r.post)]);
        show(key, { ...shown, data: appendResults(shown.data, data), hasMore: hasNextPage(data) });
      }
    } catch {
      showToast('Không tải thêm được kết quả. Bạn thử lại nhé.', 'error'); // giữ nguyên kết quả đang có, nút vẫn còn để thử lại
    }
    setLoadingMore(false);
  };

  /** Thử lại: quên kết quả đã nhớ của lựa chọn này rồi tải lại. */
  const retry = () => {
    cache.current.delete(currentKey.current);
    setReloadKey((key) => key + 1);
  };

  // Chỉ trả kết quả đúng từ khoá + tab đang xem (kết quả tạm của bộ lọc cũ vẫn tính là đúng)
  const matches = shown !== null && shown.query === query && shown.tab === tab;
  const results = matches ? shown.data : null;
  return {
    results,
    failed,
    refreshing: loading && results !== null, // đang tải bộ lọc mới, kết quả cũ vẫn trên màn hình
    hasMore: matches && shown.hasMore && !loading,
    loadingMore,
    loadMore,
    retry,
  };
}
