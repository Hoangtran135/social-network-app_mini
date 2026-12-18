import React from 'react';
import { AvatarFrame as FrameKey } from '../../types';
import { AVATAR_FRAMES } from '../../utils/avatarFrames';

interface AvatarFramePickerProps {
  avatar: string;
  value: FrameKey;
  onChange: (frame: FrameKey) => void;
}

/** Khối "Khung ảnh đại diện": mỗi khung là một nút có ảnh đại diện xem trước bên trong; khung đang chọn có viền xanh. */
export const AvatarFramePicker: React.FC<AvatarFramePickerProps> = ({
  avatar,
  value,
  onChange,
}) => (
  <div className="card rounded-2xl p-5 sm:p-6 space-y-3">
    <h3 className="section-title">Khung ảnh đại diện</h3>
    <div className="flex flex-wrap gap-3" role="group" aria-label="Chọn khung ảnh đại diện">
      {AVATAR_FRAMES.map((frame) => {
        const isSelected = value === frame.key;
        return (
          <button
            key={frame.key}
            type="button"
            aria-pressed={isSelected}
            aria-label={frame.label}
            title={frame.label}
            onClick={() => onChange(frame.key)}
            className={`flex flex-col items-center gap-1 text-[11px] font-semibold ${isSelected ? 'text-blue-600' : 'text-slate-500'}`}
          >
            <span
              className={`w-12 h-12 rounded-full p-[3px] ${frame.className || 'bg-slate-200'} ${isSelected ? 'ring-2 ring-blue-600 ring-offset-2' : ''}`}
            >
              <img src={avatar} alt="" className="w-full h-full rounded-full object-cover border-2 border-white bg-slate-200" />
            </span>
            {frame.label}
          </button>
        );
      })}
    </div>
  </div>
);
