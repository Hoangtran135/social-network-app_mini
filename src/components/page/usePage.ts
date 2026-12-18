import { useCallback, useEffect, useRef, useState } from 'react';
import { Page } from '../../types';
import { api, ApiError } from '../../utils/api';
import { getSocket } from '../../utils/socket';

type LoadStatus = 'loading' | 'ready' | 'error';

/**
 * Tải thông tin một Trang và tự tải lại khi Trang thay đổi (realtime: có người theo dõi / đánh giá / quản trị viên sửa).
 * - status: 'loading' đang tải, 'ready' đã có, 'error' lỗi.
 * - notFoundText: câu báo của server khi Trang không còn (lỗi 404). Lỗi khác (mạng, máy chủ) thì để trống
 *   để trang hiện màn hình lỗi chung kèm nút "Thử lại".
 */
export function usePage(id: string) {
  const [page, setPage] = useState<Page | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [notFoundText, setNotFoundText] = useState('');

  // Nhớ Trang đang xem: trong lúc chờ server mà người dùng đã bấm sang Trang khác thì bỏ kết quả cũ
  const currentId = useRef(id);
  currentId.current = id;

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ page: Page }>(`/pages/${id}`);
      if (currentId.current !== id) return;
      setPage(data.page);
      setStatus('ready');
    } catch (err) {
      if (currentId.current !== id) return;
      const notFound = err instanceof ApiError && err.status === 404;
      setNotFoundText(notFound ? err.message : '');
      setStatus('error');
    }
  }, [id]);

  useEffect(() => {
    setStatus('loading');
    load();
  }, [load]);

  useEffect(() => {
    const socket = getSocket();
    const onPageChanged = ({ pageId }: { pageId: string }) => {
      if (pageId === id) load();
    };
    socket.on('page:changed', onPageChanged);
    return () => {
      socket.off('page:changed', onPageChanged);
    };
  }, [id, load]);

  return { page, status, notFoundText, load };
}
