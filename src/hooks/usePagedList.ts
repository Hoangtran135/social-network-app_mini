import { useEffect, useRef, useState } from 'react';
import { api } from '../utils/api';
import { useSocial } from '../context/SocialContext';

// TẢI DANH SÁCH DÀI THEO TRANG (thành viên nhóm, người xin vào nhóm, người theo dõi Trang): mỗi trang 50 mục, bấm "Xem thêm" thì tải trang kế.
// Danh sách bài viết không dùng hook này mà dùng usePostPages (vì bài viết còn phải tự cập nhật theo realtime).

const PAGE_SIZE = 50;

/**
 * path: API trả về danh sách kèm hasMore (còn trang sau không), vd '/groups/1/members'; null = chưa được xem nên chưa tải.
 * key: tên trường chứa danh sách trong kết quả, vd 'members'.
 * version: giá trị này đổi (vd số thành viên vừa tăng) thì danh sách tự tải lại, vẫn giữ số trang đang xem.
 */
export function usePagedList<T>(path: string | null, key: string, version: unknown) {
  const { showToast } = useSocial();
  const [items, setItems] = useState<T[] | null>(null); // null = đang tải lần đầu
  const [pageCount, setPageCount] = useState(1); // đang hiện mấy trang
  const [hasMore, setHasMore] = useState(false);
  const [failed, setFailed] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const shownPath = useRef<string | null>(null); // danh sách đang hiện là của path nào
  const latest = useRef(0); // số thứ tự của lần tải mới nhất: kết quả của lần tải cũ về muộn thì bỏ

  /**
   * Tải từ trang đầu tới trang thứ `pages`, nhờ vậy đuổi / duyệt một người xong tải lại vẫn giữ đủ các trang đang xem.
   * Trả về false nếu lỗi.
   */
  const load = async (pages: number) => {
    if (!path) return true;
    latest.current += 1;
    const turn = latest.current;
    const separator = path.includes('?') ? '&' : '?';
    try {
      const all: T[] = [];
      let more = true;
      for (let page = 0; page < pages && more; page++) {
        const data = await api.get<{ hasMore: boolean } & Record<string, unknown>>(`${path}${separator}limit=${PAGE_SIZE}&skip=${page * PAGE_SIZE}`);
        all.push(...(data[key] as T[]));
        more = data.hasMore;
      }
      if (turn !== latest.current) return true;
      setItems(all);
      setHasMore(more);
      setPageCount(pages);
      setFailed(false);
      return true;
    } catch {
      if (turn !== latest.current) return true;
      setFailed(true);
      return false;
    }
  };

  /** Tải lại khi danh sách đã hiện trên màn hình: lỗi thì báo bằng toast (danh sách cũ vẫn còn). */
  const loadAgain = async (pages: number) => {
    const ok = await load(pages);
    setIsLoadingMore(false);
    if (!ok) showToast('Không tải được danh sách. Bạn thử lại nhé.', 'error');
  };

  useEffect(() => {
    if (shownPath.current === path) {
      void loadAgain(pageCount);
      return;
    }
    // Đổi sang danh sách khác → tải từ trang đầu
    shownPath.current = path;
    setItems(null);
    void load(1);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi path / version đổi; các hàm được tạo mới mỗi lần render
  }, [path, version]);

  return {
    items,
    hasMore,
    /** Chưa tải được gì cả → hiện màn hình lỗi kèm nút "Thử lại" (gọi reload). */
    failed: failed && items === null,
    isLoadingMore,
    reload: () => loadAgain(pageCount),
    loadMore: () => {
      setIsLoadingMore(true);
      return loadAgain(pageCount + 1);
    },
  };
}
