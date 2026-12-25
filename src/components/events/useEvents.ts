import { useCallback, useEffect, useRef, useState } from 'react';
import { GroupEvent } from '../../types';
import { api } from '../../utils/api';
import { errorText } from '../../utils/errorText';
import { getSocket } from '../../utils/socket';

export type EventScope = 'upcoming' | 'past';

/** Sự kiện thuộc về ai: một nhóm hoặc một trang. */
export interface EventOwner {
  type: 'group' | 'page';
  id: string;
}

/**
 * Tải danh sách sự kiện của nhóm / trang (sắp diễn ra hoặc đã qua) và tự tải lại khi có người tạo / bấm / xoá sự kiện
 * (server phát 'group:updated' hoặc 'page:changed' với what = 'events').
 * - events: null = đang tải.
 * - failed: câu báo lỗi; rỗng = không lỗi.
 */
export function useEvents(owner: EventOwner, scope: EventScope) {
  const [events, setEvents] = useState<GroupEvent[] | null>(null);
  const [failed, setFailed] = useState('');
  const base = owner.type === 'group' ? `/groups/${owner.id}` : `/pages/${owner.id}`;
  const path = `${base}/events${scope === 'past' ? '?scope=past' : ''}`;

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
    const socketEvent = owner.type === 'group' ? 'group:updated' : 'page:changed';
    const onChanged = (payload: { groupId?: string; pageId?: string; what?: string }) => {
      const changedId = owner.type === 'group' ? payload.groupId : payload.pageId;
      if (changedId === owner.id && payload.what === 'events') load();
    };
    socket.on(socketEvent, onChanged);
    return () => {
      socket.off(socketEvent, onChanged);
    };
  }, [owner.type, owner.id, load]);

  return { events, failed, load };
}
