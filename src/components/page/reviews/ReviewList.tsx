import React from 'react';
import { Star } from 'lucide-react';
import { PageReview } from '../../../types';
import { timeAgo } from '../../../utils/format';
import { Avatar, EmptyState } from '../../ui';
import { Stars } from '../../common/CommunityUi';

interface ReviewListProps {
  reviews: PageReview[];
}

/** Danh sách các đánh giá: ảnh, tên, thời gian, số sao, nhận xét. Đánh giá của mình có nhãn "Của bạn". */
export const ReviewList: React.FC<ReviewListProps> = ({ reviews }) => {
  if (reviews.length === 0) {
    return <EmptyState icon={Star} title="Chưa có đánh giá nào" description="Hãy là người đầu tiên chia sẻ cảm nhận về trang này." />;
  }
  return (
    <ul className="card divide-y divide-slate-100" aria-label="Danh sách đánh giá">
      {reviews.map((review) => (
        <li key={review.id} className="p-4 flex gap-3">
          <Avatar src={review.user.avatar} size="size-10" />
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span className="text-sm font-semibold text-slate-800">{review.user.name}</span>
              {review.mine && <span className="text-[11px] font-semibold text-blue-600">Của bạn</span>}
              <span className="text-xs text-slate-400">{timeAgo(review.updatedAt)}</span>
            </div>
            <Stars value={review.rating} />
            {review.text && <p className="mt-1 text-sm text-slate-700 whitespace-pre-line break-words">{review.text}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
};
