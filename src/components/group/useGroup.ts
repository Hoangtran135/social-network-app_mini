import { useCallback, useEffect, useRef, useState } from 'react';
import { Group } from '../../types';
import { api, ApiError } from '../../utils/api';
import { getSocket } from '../../utils/socket';

type LoadStatus = 'loading' | 'ready' | 'error';

/**
 * Tải thông tin một nhóm và tự tải lại khi nhóm thay đổi (realtime).
 * - status: 'loading' đang tải, 'ready' đã có, 'error' lỗi.
 * - notFoundText: câu báo của server khi nhóm không còn / không được xem (lỗi 404, 403). Lỗi khác (mạng, máy chủ)
 *   thì để trống để trang hiện màn hình lỗi chung kèm nút "Thử lại".
 */
export function useGroup(id: string) {
  const [group, setGroup] = useState<Group | null>(null);
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [notFoundText, setNotFoundText] = useState('');

  // Nhớ nhóm đang xem: trong lúc chờ server mà người dùng đã bấm sang nhóm khác thì bỏ kết quả cũ
  const currentId = useRef(id);
  currentId.current = id;

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ group: Group }>(`/groups/${id}`);
      if (currentId.current !== id) return;
      setGroup(data.group);
      setStatus('ready');
    } catch (err) {
      if (currentId.current !== id) return;
      const notFound = err instanceof ApiError && (err.status === 404 || err.status === 403);
      setNotFoundText(notFound ? err.message : '');
      setStatus('error');
    }
  }, [id]);

  useEffect(() => {
    setStatus('loading');
    load();
  }, [load]);

  // Realtime: quản trị viên sửa nhóm, hoặc có thông báo về nhóm này (được duyệt, bị đuổi, có yêu cầu mới...)
  // → tải lại ngay, người dùng không cần tải lại trang
  useEffect(() => {
    const socket = getSocket();
    const onGroupUpdated = ({ groupId }: { groupId: string }) => {
      if (groupId === id) load();
    };
    const onNotification = (notification: { targetType?: string; targetId?: string }) => {
      if (notification.targetType === 'group' && notification.targetId === id) load();
    };
    socket.on('group:updated', onGroupUpdated);
    socket.on('notification:new', onNotification);
    return () => {
      socket.off('group:updated', onGroupUpdated);
      socket.off('notification:new', onNotification);
    };
  }, [id, load]);

  return { group, status, notFoundText, load };
}
