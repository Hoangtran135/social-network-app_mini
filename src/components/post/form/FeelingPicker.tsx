import React from 'react';
import { FEELINGS } from './formTexts';

interface FeelingPickerProps {
  value: string;
  onChange: (feeling: string) => void;
}

/** Các nút cảm xúc. Bấm lại cảm xúc đang chọn thì bỏ chọn (trả về chuỗi rỗng). */
export const FeelingPicker: React.FC<FeelingPickerProps> = ({ value, onChange }) => (
  <div className="flex flex-wrap gap-1.5">
    {FEELINGS.map((feeling) => {
      const isSelected = value === feeling;
      return (
        <button
          key={feeling}
          type="button"
          onClick={() => onChange(isSelected ? '' : feeling)}
          className={`text-xs px-3 py-1 rounded-full ${isSelected ? 'bg-amber-500 text-white' : 'bg-slate-100 hover:bg-slate-200'}`}
        >
          {feeling}
        </button>
      );
    })}
  </div>
);
