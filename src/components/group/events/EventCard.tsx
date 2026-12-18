import React from 'react';
import { MapPin, Trash2 } from 'lucide-react';
import { GroupEvent } from '../../../types';
import { formatDateTime } from '../../../utils/adminLabels';

export type RsvpStatus = 'going' | 'interested';

const RSVP_OPTIONS: { status: RsvpStatus; label: string }[] = [
  { status: 'going', label: 'Sẽ tham gia' },
  { status: 'interested', label: 'Quan tâm' },
];

interface EventCardProps {
  event: GroupEvent;
  canDelete: boolean;
  canRsvp: boolean; // thành viên nhóm mới được bấm "Sẽ tham gia" / "Quan tâm"
  busy: boolean;
  onRsvp: (status: RsvpStatus) => void;
  onDelete: () => void;
}

/** Thẻ một sự kiện: thời gian, tên, địa điểm, mô tả, số người tham gia; nút phản hồi và nút xoá. */
export const EventCard: React.FC<EventCardProps> = ({ event, canDelete, canRsvp, busy, onRsvp, onDelete }) => {
  const creatorText = event.creator ? ` · Tạo bởi ${event.creator.name}` : '';
  return (
    <article className="card p-4 sm:p-5" aria-label={`Sự kiện ${event.title}`}>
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
            {event.goingCount} người sẽ tham gia · {event.interestedCount} người quan tâm{creatorText}
          </p>
        </div>
        {canDelete && (
          <button disabled={busy} onClick={onDelete} aria-label={`Xoá sự kiện ${event.title}`} className="icon-btn !size-9 text-rose-600">
            <Trash2 className="w-4 h-4" />
          </button>
        )}
      </div>
      {!event.ended && canRsvp && (
        <div className="mt-3 flex gap-2" role="group" aria-label="Phản hồi sự kiện">
          {RSVP_OPTIONS.map(({ status, label }) => {
            const isChosen = event.myStatus === status;
            return (
              <button
                key={status}
                disabled={busy}
                aria-pressed={isChosen}
                onClick={() => onRsvp(status)}
                className={isChosen ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'}
              >
                {label}
              </button>
            );
          })}
        </div>
      )}
      {event.ended && <p className="mt-3 text-xs font-semibold text-slate-400">Sự kiện đã kết thúc</p>}
    </article>
  );
};
