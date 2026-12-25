import { useEffect, useState } from 'react';
import { SearchResults } from '../../types';
import { api } from '../../utils/api';

const WAIT_AFTER_TYPING_MS = 250;

/**
 * Gợi ý kết quả tìm kiếm khi đang gõ. Gõ xong 250ms mới gọi server (gõ liên tục thì chỉ gọi một lần ở cuối).
 * Biến `stale`: kết quả của lần gõ cũ về muộn thì bỏ qua, không đè lên kết quả mới.
 * results = null nghĩa là chưa tìm (ô nhập trống).
 */
export function useSearchPreview(query: string) {
  const [results, setResults] = useState<SearchResults | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const text = query.trim();
    if (!text) {
      setResults(null);
      setLoading(false);
      return;
    }
    setLoading(true);
    let stale = false;
    const timer = setTimeout(async () => {
      try {
        const data = await api.get<SearchResults>(`/search?q=${encodeURIComponent(text)}&type=all`);
        if (!stale) setResults(data);
      } catch {
        // Lỗi mạng / server → coi như không có kết quả
        if (!stale) setResults({ query: text, people: [], groups: [], pages: [], posts: [], videos: [], events: [] });
      } finally {
        if (!stale) setLoading(false);
      }
    }, WAIT_AFTER_TYPING_MS);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query]);

  return { results, loading };
}
