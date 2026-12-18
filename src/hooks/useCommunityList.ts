import { useEffect, useState } from 'react';
import { api } from '../utils/api';

// Tải danh sách NHÓM hoặc TRANG cho hai trang /groups và /pages (hai trang giống nhau nên dùng chung hook này):
//   - danh sách theo tab (scope), tìm theo tên (query), lọc theo chủ đề (topic);
//   - mục "Gợi ý cho bạn": chỉ có ở tab Khám phá, khi không tìm kiếm và không lọc.

type Kind = 'groups' | 'pages';

/** Đang gõ tìm kiếm thì chờ người dùng ngừng gõ 250ms rồi mới gọi server (khỏi gọi theo từng chữ). */
const TYPING_DELAY = 250;

/** Đường dẫn API lấy danh sách, ví dụ: /groups?scope=mine&q=bong%20da&limit=60&topic=sports */
function listUrl(kind: Kind, scope: string, query: string, topic: string) {
  let url = `/${kind}?scope=${scope}&q=${encodeURIComponent(query.trim())}&limit=60`;
  if (topic) url += `&topic=${topic}`;
  return url;
}

export function useCommunityList<T extends { id: string }>(kind: Kind, scope: string, query: string, topic: string) {
  const [items, setItems] = useState<T[] | null>(null); // null = đang tải
  const [failed, setFailed] = useState(false);
  const [suggested, setSuggested] = useState<T[]>([]);
  const [reloadKey, setReloadKey] = useState(0); // tăng lên 1 = tải lại (nút "Thử lại")

  // Server trả về { groups: [...] } hoặc { pages: [...] } tuỳ loại → đọc bằng data[kind]
  useEffect(() => {
    if (scope !== 'discover' || query || topic) {
      setSuggested([]);
      return;
    }
    const loadSuggested = async () => {
      try {
        const data = await api.get<Record<string, T[]>>(`/${kind}/suggested?limit=6`);
        setSuggested(data[kind]);
      } catch {
        setSuggested([]);
      }
    };
    loadSuggested();
  }, [kind, scope, query, topic, reloadKey]);

  useEffect(() => {
    setItems(null);
    setFailed(false);
    // stale = true khi người dùng đã đổi tab / gõ tiếp → kết quả của lần gọi cũ này phải bỏ đi
    let stale = false;
    const delay = query ? TYPING_DELAY : 0;
    const loadList = async () => {
      try {
        const data = await api.get<Record<string, T[]>>(listUrl(kind, scope, query, topic));
        if (!stale) setItems(data[kind]);
      } catch {
        if (!stale) setFailed(true);
      }
    };
    const timer = setTimeout(loadList, delay);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [kind, scope, query, topic, reloadKey]);

  // Mục đã nằm trong "Gợi ý cho bạn" thì không lặp lại ở danh sách bên dưới
  const suggestedIds = new Set(suggested.map((item) => item.id));
  let rest: T[] | null = null;
  if (items) rest = items.filter((item) => !suggestedIds.has(item.id));

  const reload = () => setReloadKey((key) => key + 1);
  return { rest, suggested, failed, reload };
}
