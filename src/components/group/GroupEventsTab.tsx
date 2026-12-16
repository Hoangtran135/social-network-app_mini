import React, { useCallback, useEffect, useState } from 'react';
import { CalendarDays, CalendarPlus, MapPin, Trash2 } from 'lucide-react';
import { api } from '../../utils/api';
import { getSocket } from '../../utils/socket';
import { Group, GroupEvent } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { useManageAction } from '../../hooks/useManageAction';
import { formatDateTime } from '../../utils/adminLabels';
import { AdminSection, EmptyState, ErrorState, FormField, ListSkeleton, TabButton } from '../ui';

// Tab "Sự kiện" của nhóm: sự kiện sắp diễn ra / đã qua, thành viên bấm "Sẽ tham gia" hoặc "Quan tâm", quản trị viên tạo và xoá sự kiện.
// Tự cập nhật khi người khác tạo / bấm / xoá (group:updated, what = events).

const RSVP: { status: 'going' | 'interested'; label: string }[] = [
  { status: 'going', label: 'Sẽ tham gia' },
  { status: 'interested', label: 'Quan tâm' },
];

const emptyForm = { title: '', startsAt: '', endsAt: '', location: '', description: '' };

export const GroupEventsTab: React.FC<{ group: Group }> = ({ group }) => {
  const { currentUser } = useAuth();
  const confirm = useConfirm();
  const [scope, setScope] = useState<'upcoming' | 'past'>('upcoming');
  const [events, setEvents] = useState<GroupEvent[] | null>(null);
  const [failed, setFailed] = useState('');
  const [form, setForm] = useState<typeof emptyForm | null>(null);
  const isAdmin = group.myRole === 'owner' || group.myRole === 'admin';
  const isMember = !!group.myRole;

  const load = useCallback(async () => {
    try {
      setEvents((await api.get<{ events: GroupEvent[] }>(`/groups/${group.id}/events${scope === 'past' ? '?scope=past' : ''}`)).events);
      setFailed('');
    } catch (err) {
      setFailed(err instanceof Error ? err.message : 'Không tải được sự kiện.');
    }
  }, [group.id, scope]);
  useEffect(() => {
    setEvents(null);
    void load();
  }, [load]);

  useEffect(() => {
    const socket = getSocket();
    const onUpdated = ({ groupId, what }: { groupId: string; what?: string }) => groupId === group.id && what === 'events' && void load();
    socket.on('group:updated', onUpdated);
    return () => void socket.off('group:updated', onUpdated);
  }, [group.id, load]);

  const { act, busy } = useManageAction(load);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form || !form.title.trim() || !form.startsAt) return;
    const ok = await act(
      () => api.post(`/groups/${group.id}/events`, { title: form.title.trim(), description: form.description.trim(), location: form.location.trim(), startsAt: new Date(form.startsAt).toISOString(), ...(form.endsAt ? { endsAt: new Date(form.endsAt).toISOString() } : {}) }),
      'Đã tạo sự kiện.'
    );
    if (ok) setForm(null);
  };

  const rsvp = (event: GroupEvent, status: 'going' | 'interested') => act(() => api.post(`/groups/${group.id}/events/${event.id}/rsvp`, { status: event.myStatus === status ? 'none' : status }), event.myStatus === status ? 'Đã bỏ chọn.' : status === 'going' ? 'Bạn sẽ tham gia sự kiện này.' : 'Đã đánh dấu quan tâm.');
  const remove = async (event: GroupEvent) => (await confirm(`Xoá sự kiện "${event.title}"?`)) && act(() => api.delete(`/groups/${group.id}/events/${event.id}`), 'Đã xoá sự kiện.');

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
        {isAdmin && !form && (
          <button onClick={() => setForm(emptyForm)} className="btn-primary btn-sm">
            <CalendarPlus className="w-4 h-4" /> Tạo sự kiện
          </button>
        )}
      </div>

      {form && (
        <AdminSection icon={CalendarPlus} title="Sự kiện mới">
          <form onSubmit={create} className="space-y-3">
            <FormField label="Tên sự kiện" required maxLength={100} value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            <div className="grid sm:grid-cols-2 gap-3">
              <FormField label="Bắt đầu" type="datetime-local" required value={form.startsAt} onChange={(e) => setForm({ ...form, startsAt: e.target.value })} />
              <FormField label="Kết thúc (không bắt buộc)" type="datetime-local" value={form.endsAt} onChange={(e) => setForm({ ...form, endsAt: e.target.value })} />
            </div>
            <FormField label="Địa điểm" maxLength={200} value={form.location} onChange={(e) => setForm({ ...form, location: e.target.value })} placeholder="VD: Quán cà phê Góc Phố hoặc liên kết họp online" />
            <textarea rows={3} maxLength={2000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Mô tả (không bắt buộc)" aria-label="Mô tả sự kiện" className="input resize-none" />
            <div className="flex gap-2">
              <button type="submit" disabled={busy || !form.title.trim() || !form.startsAt} className="btn-primary">
                Tạo sự kiện
              </button>
              <button type="button" onClick={() => setForm(null)} className="btn-secondary">
                Huỷ
              </button>
            </div>
          </form>
        </AdminSection>
      )}

      {failed ? (
        <ErrorState title={failed} onRetry={() => void load()} />
      ) : events === null ? (
        <ListSkeleton count={2} />
      ) : events.length === 0 ? (
        <EmptyState icon={CalendarDays} title={scope === 'upcoming' ? 'Chưa có sự kiện nào sắp diễn ra' : 'Chưa có sự kiện nào đã qua'} description={scope === 'upcoming' && isAdmin ? 'Hãy tạo sự kiện đầu tiên để mọi người cùng gặp gỡ.' : undefined} />
      ) : (
        events.map((event) => (
          <article key={event.id} className="card p-4 sm:p-5" aria-label={`Sự kiện ${event.title}`}>
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-xs font-semibold text-rose-600 uppercase tracking-wide">{formatDateTime(event.startsAt)}</p>
                <h3 className="section-title break-words">{event.title}</h3>
                {event.location && (
                  <p className="mt-1 flex items-center gap-1.5 text-sm text-slate-600 break-words">
                    <MapPin className="w-4 h-4 text-slate-400 shrink-0" /> {event.location}
                  </p>
                )}
                {event.description && <p className="mt-2 text-sm text-slate-700 whitespace-pre-line break-words">{event.description}</p>}
                <p className="mt-2 text-xs text-slate-500">
                  {event.goingCount} người sẽ tham gia · {event.interestedCount} người quan tâm{event.creator ? ` · Tạo bởi ${event.creator.name}` : ''}
                </p>
              </div>
              {(isAdmin || event.creator?.id === currentUser?.id) && (
                <button disabled={busy} onClick={() => void remove(event)} aria-label={`Xoá sự kiện ${event.title}`} className="icon-btn !size-9 text-rose-600">
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
            {!event.ended && isMember && (
              <div className="mt-3 flex gap-2" role="group" aria-label="Phản hồi sự kiện">
                {RSVP.map(({ status, label }) => (
                  <button key={status} disabled={busy} aria-pressed={event.myStatus === status} onClick={() => void rsvp(event, status)} className={event.myStatus === status ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}>
                    {label}
                  </button>
                ))}
              </div>
            )}
            {event.ended && <p className="mt-3 text-xs font-semibold text-slate-400">Sự kiện đã kết thúc</p>}
          </article>
        ))
      )}
    </div>
  );
};
