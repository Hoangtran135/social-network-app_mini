import React from 'react';
import { ReviewSummary } from '../../../types';
import { Stars } from '../../common/CommunityUi';

const STARS_HIGH_TO_LOW = [5, 4, 3, 2, 1];

interface ReviewSummaryCardProps {
  summary: ReviewSummary;
}

/** Thẻ tổng quan: điểm trung bình, số đánh giá và thanh phân bố số sao (bao nhiêu người chấm 5 sao, 4 sao...). */
export const ReviewSummaryCard: React.FC<ReviewSummaryCardProps> = ({ summary }) => {
  /** Độ dài thanh của mức sao: tỉ lệ số người chấm mức đó trên tổng số đánh giá. */
  const barPercent = (count: number) => (summary.count ? (count / summary.count) * 100 : 0);

  return (
    <section className="card p-4 sm:p-5 flex flex-col sm:flex-row gap-5 sm:items-center">
      <div className="text-center sm:w-36 shrink-0">
        <div className="text-4xl font-bold text-slate-900" data-testid="rating-avg">
          {summary.count ? summary.avg.toFixed(1) : '–'}
        </div>
        <Stars value={summary.avg} className="w-5 h-5" />
        <div className="text-xs text-slate-500 mt-1">{summary.count} đánh giá</div>
      </div>
      <ul className="flex-1 space-y-1.5" aria-label="Phân bố số sao">
        {STARS_HIGH_TO_LOW.map((star) => {
          const count = summary.histogram[star - 1]; // histogram[0] = số người chấm 1 sao, ...
          return (
            <li key={star} className="flex items-center gap-2 text-xs text-slate-600">
              <span className="w-10 shrink-0">{star} sao</span>
              <span className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                <span className="block h-full bg-amber-400" style={{ width: `${barPercent(count)}%` }} />
              </span>
              <span className="w-6 text-right">{count}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
