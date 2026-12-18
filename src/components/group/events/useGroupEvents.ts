import { useCallback, useEffect, useRef, useState } from 'react';
import { GroupEvent } from '../../../types';
import { api } from '../../../utils/api';
import { errorText } from '../../../utils/errorText';
import { getSocket } from '../../../utils/socket';

export type EventScope = 'upcoming' | 'past';

/**
 * Tải danh sách sự kiện của nhóm (sắp diễn ra hoặc đã qua) và tự tải lại khi có người tạo / bấm / xoá sự kiện
 * (server phát 'group:updated' với what = 'events').
 * - events: null = đang tải.
 * - failed: câu báo lỗi; rỗng = không lỗi.
 */
export function useGroupEvents(groupId: string, scope: EventScope) {
  const [events, setEvents] = useState<GroupEvent[] | null>(null);
  const [failed, setFailed] = useState('');
  const path = `/groups/${groupId}/events${scope === 'past' ? '?scope=past' : ''}`;

  // Nhớ danh sách đang xem: trong lúc chờ server mà người dùng đã bấm sang tab kia thì bỏ kết quả cũ
  const currentPath = useRef(path);
  currentPath.current = path;

  const load = useCallback(async () => {
    try {
      const data = await api.get<{ events: GroupEvent[] }>(path);
      if (currentPath.current !== path) return;
      setEvents(data.events);
      setFailed('');
    } catch (err) {
      if (currentPath.current === path) setFailed(errorText(err, 'Không tải được sự kiện.'));
    }
  }, [path]);

  useEffect(() => {
    setEvents(null);
    setFailed('');
    load();
  }, [load]);

  useEffect(() => {
    const socket = getSocket();
    const onGroupUpdated = ({ groupId: changedId, what }: { groupId: string; what?: string }) => {
      if (changedId === groupId && what === 'events') load();
    };
    socket.on('group:updated', onGroupUpdated);
    return () => {
      socket.off('group:updated', onGroupUpdated);
    };
  }, [groupId, load]);

  return { events, failed, load };
}
