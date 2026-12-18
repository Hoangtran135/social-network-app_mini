import React from 'react';
import { BarChart3, Plus, X, Check } from 'lucide-react';
import { Poll } from '../../types';
import { useSocial } from '../../context/SocialContext';
import { pollEnded, pollTimeLeft } from '../../utils/community';
import { PollDraft } from '../../utils/poll';

// Thăm dò ý kiến: PollEditor (soạn trong hộp thoại đăng bài) và PollView (hiện trong thẻ bài, bấm để bình chọn).

const DURATIONS = [
  { hours: 0, label: 'Không giới hạn' },
  { hours: 24, label: '1 ngày' },
  { hours: 72, label: '3 ngày' },
  { hours: 168, label: '1 tuần' },
];

interface PollEditorProps {
  value: PollDraft;
  onChange: (poll: PollDraft) => void;
  onRemove: () => void;
}

export const PollEditor: React.FC<PollEditorProps> = ({ value, onChange, onRemove }) => {
  const setOption = (i: number, text: string) => onChange({ ...value, options: value.options.map((o, j) => (j === i ? text : o)) });
  return (
    <div className="p-3 rounded-xl border border-slate-200 bg-slate-50 space-y-2.5" role="group" aria-label="Thăm dò ý kiến">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <BarChart3 className="w-4 h-4 text-blue-600" /> Thăm dò ý kiến
        </span>
        <button type="button" onClick={onRemove} aria-label="Bỏ thăm dò" className="p-1 rounded-full hover:bg-slate-200 text-slate-400">
          <X className="w-4 h-4" />
        </button>
      </div>
      {value.options.map((option, i) => (
        <div key={i} className="flex items-center gap-2">
          <input
            value={option}
            maxLength={100}
            onChange={(e) => setOption(i, e.target.value)}
            placeholder={`Lựa chọn ${i + 1}`}
            aria-label={`Lựa chọn ${i + 1}`}
            className="input flex-1 min-w-0"
          />
          {value.options.length > 2 && (
            <button
              type="button"
              onClick={() => onChange({ ...value, options: value.options.filter((_, j) => j !== i) })}
              aria-label={`Xoá lựa chọn ${i + 1}`}
              className="p-1.5 rounded-full hover:bg-slate-200 text-slate-400"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      ))}
      {value.options.length < 6 && (
        <button
          type="button"
          onClick={() => onChange({ ...value, options: [...value.options, ''] })}
          className="text-xs font-semibold text-blue-600 hover:underline inline-flex items-center gap-1"
        >
          <Plus className="w-3.5 h-3.5" /> Thêm lựa chọn
        </button>
      )}
      <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-slate-600">
        <label className="inline-flex items-center gap-1.5 cursor-pointer">
          <input
            type="checkbox"
            checked={value.multiple}
            onChange={(e) => onChange({ ...value, multiple: e.target.checked })}
            className="accent-blue-600"
          /> Cho chọn nhiều đáp án
        </label>
        <label className="inline-flex items-center gap-1.5">
          Thời hạn
          <select
            value={value.durationHours ?? 0}
            onChange={(e) => onChange({ ...value, durationHours: Number(e.target.value) || undefined })}
            aria-label="Thời hạn bình chọn"
            className="bg-white border border-slate-200 rounded-lg px-2 py-1"
          >
            {DURATIONS.map((d) => (
              <option key={d.hours} value={d.hours}>
                {d.label}
              </option>
            ))}
          </select>
        </label>
      </div>
    </div>
  );
};

interface PollViewProps {
  postId: string;
  poll: Poll;
}

export const PollView: React.FC<PollViewProps> = ({ postId, poll }) => {
  const { votePoll } = useSocial();
  const ended = pollEnded(poll.endsAt);
  let total = 0; // tổng số phiếu của mọi lựa chọn
  for (const option of poll.options) total += option.votes;
  const left = pollTimeLeft(poll.endsAt);

  /** Chọn một: bấm lựa chọn đang chọn để rút phiếu. Chọn nhiều: bấm để bật / tắt từng lựa chọn. */
  const toggle = (index: number) => {
    if (ended) return;
    const mine = poll.myVotes;
    const alreadyChosen = mine.includes(index);
    let next: number[];
    if (poll.multiple) next = alreadyChosen ? mine.filter((i) => i !== index) : [...mine, index]; // bật / tắt lựa chọn này
    else next = alreadyChosen ? [] : [index]; // chọn một: bấm lại = rút phiếu
    void votePoll(postId, next);
  };

  return (
    <div className="px-5 pb-3 space-y-2" role="group" aria-label="Thăm dò ý kiến">
      {poll.options.map((option, i) => {
        const percent = total ? Math.round((option.votes / total) * 100) : 0;
        const chosen = poll.myVotes.includes(i);
        return (
          <button
            key={i}
            type="button"
            onClick={() => toggle(i)}
            disabled={ended}
            aria-pressed={chosen}
            className={`relative w-full text-left rounded-xl border overflow-hidden px-3.5 py-2.5 text-sm transition-colors ${chosen ? 'border-blue-500' : 'border-slate-200 hover:border-blue-300'} disabled:cursor-default`}
          >
            <span aria-hidden="true" className={`absolute inset-y-0 left-0 ${chosen ? 'bg-blue-100' : 'bg-slate-100'}`} style={{ width: `${percent}%` }} />
            <span className="relative flex items-center justify-between gap-3">
              <span className="flex items-center gap-2 min-w-0 break-words">
                {chosen && <Check className="w-4 h-4 text-blue-600 shrink-0" />} {option.text}
              </span>
              <span className="shrink-0 text-xs font-semibold text-slate-600">
                {percent}% · {option.votes}
              </span>
            </span>
          </button>
        );
      })}
      <p className="text-xs text-slate-500">
        {poll.totalVoters} người đã bình chọn{poll.multiple ? ' · chọn nhiều đáp án' : ''}
        {left && <span className={ended ? 'text-rose-600 font-semibold' : ''}> · {left}</span>}
      </p>
    </div>
  );
};
