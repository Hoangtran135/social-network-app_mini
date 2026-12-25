import React, { useState } from 'react';
import { CalendarDays, CalendarPlus } from 'lucide-react';
import { GroupEvent } from '../../types';
import { api } from '../../utils/api';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { useManageAction } from '../../hooks/useManageAction';
import { EmptyState, ErrorState, ListSkeleton, TabButton } from '../ui';
import { EventOwner, EventScope, useEvents } from './useEvents';
import { NewEventForm, NewEventData } from './NewEventForm';
import { EventCard, RsvpStatus } from './EventCard';

// Tab "Sự kiện" dùng chung cho nhóm và trang: sự kiện sắp diễn ra / đã qua, bấm "Sẽ tham gia" hoặc "Quan tâm",
// người quản lý tạo và xoá sự kiện. Tự cập nhật khi người khác tạo / bấm / xoá.

/** Câu báo sau khi bấm "Sẽ tham gia" / "Quan tâm" (bấm lại lựa chọn đang chọn = bỏ chọn). */
function rsvpMessage(isUndo: boolean, status: RsvpStatus) {
  if (isUndo) return 'Đã bỏ chọn.';
  if (status === 'going') return 'Bạn sẽ tham gia sự kiện này.';
  return 'Đã đánh dấu quan tâm.';
}

interface EventsTabProps {
  owner: EventOwner;
  canManage: boolean; // tạo sự kiện và xoá mọi sự kiện (quản trị viên nhóm / người quản lý trang)
  canRsvp: boolean; // bấm "Sẽ tham gia" / "Quan tâm" được
}

export const EventsTab: React.FC<EventsTabProps> = ({ owner, canManage, canRsvp }) => {
  const { currentUser } = useAuth();
  const confirm = useConfirm();
  const [scope, setScope] = useState<EventScope>('upcoming');
  const [creating, setCreating] = useState(false); // đang mở form tạo sự kiện
  const { events, failed, load } = useEvents(owner, scope);
  const { act, busy } = useManageAction(load);
  const base = owner.type === 'group' ? `/groups/${owner.id}` : `/pages/${owner.id}`;

  const create = async (data: NewEventData) => {
    const ok = await act(() => api.post(`${base}/events`, data), 'Đã tạo sự kiện.');
    if (ok) setCreating(false);
  };

  const rsvp = (event: GroupEvent, status: RsvpStatus) => {
    const isUndo = event.myStatus === status;
    const newStatus = isUndo ? 'none' : status;
    return act(() => api.post(`${base}/events/${event.id}/rsvp`, { status: newStatus }), rsvpMessage(isUndo, status));
  };

  const remove = async (event: GroupEvent) => {
    if (!(await confirm(`Xoá sự kiện "${event.title}"?`))) return;
    await act(() => api.delete(`${base}/events/${event.id}`), 'Đã xoá sự kiện.');
  };

  const emptyTitle = scope === 'upcoming' ? 'Chưa có sự kiện nào sắp diễn ra' : 'Chưa có sự kiện nào đã qua';
  const emptyDescription = scope === 'upcoming' && canManage ? 'Hãy tạo sự kiện đầu tiên để mọi người cùng gặp gỡ.' : undefined;

  return (
    <div className="space-y-4">
      <div className="card p-2 flex items-center justify-between gap-2">
        <div className="flex gap-1">
          <TabButton active={scope === 'upcoming'} onClick={() => setScope('upcoming')}>
            Sắp diễn ra
          </TabButton>
          <TabButton active={scope === 'past'} onClick={() => setScope('past')}>
            Đã qua
          </TabButton>
        </div>
        {canManage && !creating && (
          <button onClick={() => setCreating(true)} className="btn-primary btn-sm">
            <CalendarPlus className="w-4 h-4" /> Tạo sự kiện
          </button>
        )}
      </div>

      {creating && <NewEventForm busy={busy} onSubmit={create} onCancel={() => setCreating(false)} />}

      {failed && <ErrorState title={failed} onRetry={load} />}
      {!failed && events === null && <ListSkeleton count={2} />}
      {!failed && events?.length === 0 && <EmptyState icon={CalendarDays} title={emptyTitle} description={emptyDescription} />}
      {!failed &&
        events?.map((event) => (
          <EventCard
            key={event.id}
            event={event}
            canDelete={canManage || event.creator?.id === currentUser?.id}
            canRsvp={canRsvp}
            busy={busy}
            onRsvp={(status) => rsvp(event, status)}
            onDelete={() => remove(event)}
          />
        ))}
    </div>
  );
};
