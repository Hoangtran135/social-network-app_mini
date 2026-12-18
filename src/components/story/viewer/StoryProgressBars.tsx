import React from 'react';

/** Độ dài thanh của story thứ `i`: story đã xem đầy, story đang xem theo `progress`, story sau trống. */
function barWidth(i: number, current: number, progress: number) {
  if (i < current) return '100%';
  if (i === current) return `${progress}%`;
  return '0%';
}

interface StoryProgressBarsProps {
  ids: string[];
  current: number;
  progress: number;
}

/** Hàng thanh tiến trình trên đầu trình xem story, mỗi story một thanh. */
export const StoryProgressBars: React.FC<StoryProgressBarsProps> = ({ ids, current, progress }) => (
  <div className="absolute top-3 inset-x-3 z-30 flex gap-1.5">
    {ids.map((id, i) => (
      <div key={id} className="flex-1 h-1 bg-white/30 rounded-full overflow-hidden">
        <div className="h-full bg-white" style={{ width: barWidth(i, current, progress) }} />
      </div>
    ))}
  </div>
);
