import React from 'react';
import { TOPICS } from '../utils/topics';

// Bộ chọn nhiều chủ đề dạng chip (đăng ký, sửa hồ sơ, đăng bài). `max` = số chủ đề tối đa được chọn.

export const TopicPicker: React.FC<{ value: string[]; onChange: (ids: string[]) => void; max?: number; label?: string }> = ({ value, onChange, max = 8, label = 'Chủ đề' }) => {
  // Đang chọn → bỏ chọn; chưa chọn → chọn thêm (khi đã đủ `max` thì các chủ đề còn lại bị khoá nên không bấm được)
  const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {TOPICS.map((t) => {
        const selected = value.includes(t.id);
        const locked = !selected && value.length >= max;
        return (
          <button
            key={t.id}
            type="button"
            aria-pressed={selected}
            disabled={locked}
            onClick={() => toggle(t.id)}
            className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${selected ? 'bg-blue-600 border-blue-600 text-white' : 'bg-white border-slate-200 text-slate-700 hover:border-blue-300 disabled:opacity-40 disabled:hover:border-slate-200'}`}
          >
            {t.emoji} {t.label}
          </button>
        );
      })}
    </div>
  );
};
