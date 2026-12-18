import React from 'react';
import { Star, Trash2 } from 'lucide-react';

interface MyReviewFormProps {
  hasReview: boolean; // mình đã đánh giá trang này trước đó (đang sửa)
  rating: number;
  onRatingChange: (rating: number) => void;
  text: string;
  onTextChange: (text: string) => void;
  busy: boolean;
  onSubmit: () => void;
  onDelete: () => void;
}

/** Ô đánh giá của mình: chọn 1–5 sao, viết nhận xét (không bắt buộc), gửi / cập nhật / xoá. */
export const MyReviewForm: React.FC<MyReviewFormProps> = (props) => {
  const { hasReview, rating, onRatingChange, text, onTextChange, busy, onSubmit, onDelete } = props;
  return (
    <form
      className="card p-4 sm:p-5 space-y-3"
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
      }}
    >
      <h3 className="section-title">{hasReview ? 'Đánh giá của bạn' : 'Đánh giá trang này'}</h3>
      <div role="radiogroup" aria-label="Số sao" className="flex gap-1">
        {[1, 2, 3, 4, 5].map((star) => (
          <button
            key={star}
            type="button"
            role="radio"
            aria-checked={rating === star}
            aria-label={`${star} sao`}
            onClick={() => onRatingChange(star)}
            className="p-0.5"
          >
            {/* Tô vàng các sao từ 1 tới số sao đang chọn */}
            <Star className={`w-7 h-7 ${rating >= star ? 'fill-amber-400 text-amber-400' : 'text-slate-300 hover:text-amber-300'}`} />
          </button>
        ))}
      </div>
      <textarea
        rows={3}
        maxLength={1000}
        value={text}
        onChange={(e) => onTextChange(e.target.value)}
        placeholder="Chia sẻ trải nghiệm của bạn (không bắt buộc)"
        aria-label="Nhận xét"
        className="input resize-none"
      />
      <div className="flex gap-2">
        <button type="submit" disabled={!rating || busy} className="btn-primary">
          {hasReview ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}
        </button>
        {hasReview && (
          <button type="button" disabled={busy} onClick={onDelete} className="btn-secondary !text-rose-600 hover:!bg-rose-50">
            <Trash2 className="w-4 h-4" /> Xoá
          </button>
        )}
      </div>
    </form>
  );
};
