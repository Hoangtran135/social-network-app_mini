import React, { useState } from 'react';
import { DayCount } from '../../types';

// Biểu đồ cột theo ngày (thống kê nhóm, thống kê trang): vẽ bằng thẻ div, không cần thư viện.
// Rê chuột vào một cột để xem số của ngày đó; bảng ẩn bên dưới để trình đọc màn hình đọc được số liệu.

/** "2026-12-26" → "26/12". */
function shortDay(day: string) {
  const [, month, date] = day.split('-');
  return `${date}/${month}`;
}

interface DayBarsProps {
  title: string;
  days: DayCount[];
}

/** Biểu đồ cột theo ngày. Cột cao nhất chạm đỉnh; ngày bằng 0 vẫn có vạch mỏng để thấy đủ 14 ngày. */
export const DayBars: React.FC<DayBarsProps> = ({ title, days }) => {
  const [hovered, setHovered] = useState<number | null>(null);
  if (days.length === 0) return null; // chưa có số liệu ngày nào thì không vẽ
  let max = 0;
  let total = 0;
  for (const { count } of days) {
    if (count > max) max = count;
    total += count;
  }
  const active = hovered === null ? null : days[hovered];

  return (
    <figure className="min-w-0">
      <figcaption className="flex items-baseline justify-between gap-2 mb-2">
        <span className="text-xs font-semibold text-slate-700">{title}</span>
        <span className="text-[11px] text-slate-500 tabular-nums">
          {active ? `${shortDay(active.day)}: ${active.count}` : `Tổng ${total}`}
        </span>
      </figcaption>
      <div className="h-24 flex items-end gap-0.5 border-b border-slate-200" aria-hidden="true">
        {days.map((day, index) => {
          const percent = max === 0 ? 0 : (day.count / max) * 100;
          // Ngày bằng 0: vạch xám mỏng; có số: cột xanh (đậm hơn khi rê chuột)
          let color = 'bg-slate-200';
          if (day.count > 0) color = hovered === index ? 'bg-blue-700' : 'bg-blue-500';
          return (
            <div
              key={day.day}
              className="flex-1 h-full flex items-end cursor-default"
              onMouseEnter={() => setHovered(index)}
              onMouseLeave={() => setHovered(null)}
            >
              <div
                className={`w-full rounded-t ${color}`}
                style={{ height: day.count > 0 ? `${percent}%` : '2px' }}
              />
            </div>
          );
        })}
      </div>
      <div className="mt-1 flex justify-between text-[10px] text-slate-400" aria-hidden="true">
        <span>{shortDay(days[0].day)}</span>
        <span>{shortDay(days[days.length - 1].day)}</span>
      </div>
      {/* Bảng số liệu cho trình đọc màn hình */}
      <table className="sr-only">
        <caption>{title} theo ngày</caption>
        <tbody>
          {days.map((day) => (
            <tr key={day.day}>
              <th scope="row">{shortDay(day.day)}</th>
              <td>{day.count}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  );
};
