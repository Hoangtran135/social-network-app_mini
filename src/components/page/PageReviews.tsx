import React, { useCallback, useEffect, useState } from 'react';
import { api } from '../../utils/api';
import { Page, PageReview, ReviewSummary } from '../../types';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { useSocial } from '../../context/SocialContext';
import { useManageAction } from '../../hooks/useManageAction';
import { ErrorState, ListSkeleton, LoadMoreButton } from '../ui';
import { ReviewSummaryCard } from './reviews/ReviewSummaryCard';
import { MyReviewForm } from './reviews/MyReviewForm';
import { ReviewList } from './reviews/ReviewList';

// Tab "Đánh giá" của Trang: điểm trung bình + phân bố số sao, ô đánh giá của mình (1–5 sao + nhận xét, sửa / xoá được)
// và danh sách đánh giá (tải 10 cái một lần). Quản trị viên của trang không tự đánh giá được.
// Các phần con nằm trong thư mục reviews/.

const PAGE_SIZE = 10;
type ReviewsData = { reviews: PageReview[]; mine: PageReview | null; summary: ReviewSummary };

interface PageReviewsProps {
  page: Page;
  reload: () => void;
}

export const PageReviews: React.FC<PageReviewsProps> = ({ page, reload }) => {
  const confirm = useConfirm();
  const { showToast } = useSocial();
  const [data, setData] = useState<ReviewsData | null>(null);
  const [failed, setFailed] = useState(false);
  const [rating, setRating] = useState(0); // số sao đang chọn trong ô đánh giá của mình (0 = chưa chọn)
  const [text, setText] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);

  // Tải trang đầu; ô đánh giá điền sẵn đánh giá cũ của mình (nếu có)
  const load = useCallback(async () => {
    try {
      const result = await api.get<ReviewsData>(`/pages/${page.id}/reviews?limit=${PAGE_SIZE}`);
      setData(result);
      setRating(result.mine?.rating ?? 0);
      setText(result.mine?.text ?? '');
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [page.id]);

  useEffect(() => {
    load();
  }, [load]);

  // Gửi / xoá đánh giá xong: tải lại đánh giá, và tải lại Trang (điểm trung bình ở phần đầu trang đổi theo)
  const { act, busy } = useManageAction(async () => {
    await load();
    reload();
  });

  if (failed) return <ErrorState title="Không tải được đánh giá" onRetry={() => load()} />;
  if (!data) return <ListSkeleton count={2} />;
  const { reviews, mine, summary } = data;
  const isAdmin = !!page.myRole;

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const more = await api.get<ReviewsData>(`/pages/${page.id}/reviews?limit=${PAGE_SIZE}&skip=${reviews.length}`);
      const fresh = more.reviews.filter((review) => !reviews.some((old) => old.id === review.id)); // bỏ cái đã có
      setData({ ...data, reviews: [...reviews, ...fresh] });
    } catch {
      showToast('Không tải thêm được đánh giá. Bạn thử lại nhé.', 'error');
    }
    setLoadingMore(false);
  };

  const submit = () => {
    if (!rating) return;
    const doneMessage = mine ? 'Đã cập nhật đánh giá của bạn.' : 'Cảm ơn bạn đã đánh giá!';
    act(() => api.post(`/pages/${page.id}/reviews`, { rating, text: text.trim() }), doneMessage);
  };

  const remove = async () => {
    if (await confirm('Xoá đánh giá của bạn?')) await act(() => api.delete(`/pages/${page.id}/reviews`), 'Đã xoá đánh giá.');
  };

  return (
    <div className="space-y-4">
      <ReviewSummaryCard summary={summary} />

      {isAdmin ? (
        <p className="text-xs text-slate-500 text-center">Quản trị viên không thể tự đánh giá trang của mình.</p>
      ) : (
        <MyReviewForm
          hasReview={!!mine}
          rating={rating}
          onRatingChange={setRating}
          text={text}
          onTextChange={setText}
          busy={busy}
          onSubmit={submit}
          onDelete={remove}
        />
      )}

      <ReviewList reviews={reviews} />
      {reviews.length < summary.count && (
        <LoadMoreButton loading={loadingMore} onClick={loadMore}>
          Xem thêm đánh giá
        </LoadMoreButton>
      )}
    </div>
  );
};
