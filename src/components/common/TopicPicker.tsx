import React from 'react';
import { TOPICS } from '../../utils/topics';
import { toggleId } from '../../utils/toggleId';
import { ChipButton } from '../ui';

// Bộ chọn nhiều chủ đề dạng chip (đăng ký, sửa hồ sơ, đăng bài). `max` = số chủ đề tối đa được chọn.
// TopicField = TopicPicker kèm tiêu đề, dùng trong các form tạo / sửa nhóm và trang.

interface TopicPickerProps {
  value: string[];
  onChange: (ids: string[]) => void;
  max?: number;
  label?: string;
}

export const TopicPicker: React.FC<TopicPickerProps> = ({ value, onChange, max = 8, label = 'Chủ đề' }) => (
  <div role="group" aria-label={label} className="flex flex-wrap gap-2">
    {TOPICS.map((t) => {
      const selected = value.includes(t.id);
      const locked = !selected && value.length >= max; // đã chọn đủ `max` → các chủ đề còn lại bị khoá
      return (
        <ChipButton key={t.id} selected={selected} disabled={locked} onClick={() => onChange(toggleId(value, t.id))}>
          {t.emoji} {t.label}
        </ChipButton>
      );
    })}
  </div>
);

interface TopicFieldProps {
  label: string;
  value: string[];
  onChange: (ids: string[]) => void;
  hint?: string;
}

/** Ô chọn chủ đề cho nhóm / trang: tiêu đề + gợi ý nhỏ trong ngoặc + bộ chọn (tối đa 3 chủ đề). */
export const TopicField: React.FC<TopicFieldProps> = ({
  label,
  value,
  onChange,
  hint = 'tối đa 3; bỏ trống thì tự gán',
}) => (
  <div>
    <p className="field-label mb-1.5">
      {label} <span className="font-normal normal-case text-slate-400">({hint})</span>
    </p>
    <TopicPicker value={value} onChange={onChange} max={3} label={label} />
  </div>
);
