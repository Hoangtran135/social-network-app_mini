import React, { useCallback, useEffect, useState } from 'react';
import { Star, Trash2 } from 'lucide-react';
import { api } from '../../utils/api';
import { Page, PageReview, ReviewSummary } from '../../types';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { useManageAction } from '../../hooks/useManageAction';
import { timeAgo } from '../../utils/format';
import { Avatar, EmptyState, ErrorState, ListSkeleton } from '../ui';
import { Stars } from '../CommunityUi';

// Tab "Đánh giá" của Trang: điểm trung bình + phân bố số sao, ô đánh giá của mình (1–5 sao + nhận xét, sửa / xoá được) và danh sách đánh giá.
// Quản trị viên của trang không tự đánh giá được.

const PAGE_SIZE = 10;
type Data = { reviews: PageReview[]; mine: PageReview | null; summary: ReviewSummary };

export const PageReviews: React.FC<{ page: Page; reload: () => void }> = ({ page, reload }) => {
  const confirm = useConfirm();
  const [data, setData] = useState<Data | null>(null);
  const [failed, setFailed] = useState(false);
  const [rating, setRating] = useState(0);
  const [text, setText] = useState('');
  const [loadingMore, setLoadingMore] = useState(false);

  const load = useCallback(async () => {
    try {
      const d = await api.get<Data>(`/pages/${page.id}/reviews?limit=${PAGE_SIZE}`);
      setData(d);
      setRating(d.mine?.rating ?? 0);
      setText(d.mine?.text ?? '');
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, [page.id]);
  useEffect(() => {
    void load();
  }, [load]);
  const { act, busy } = useManageAction(async () => {
    await load();
    reload();
  });

  if (failed) return <ErrorState title="Không tải được đánh giá" onRetry={() => void load()} />;
  if (!data) return <ListSkeleton count={2} />;
  const { reviews, mine, summary } = data;
  const isAdmin = !!page.myRole;

  const loadMore = async () => {
    setLoadingMore(true);
    try {
      const more = await api.get<Data>(`/pages/${page.id}/reviews?limit=${PAGE_SIZE}&skip=${reviews.length}`);
      setData({ ...data, reviews: [...reviews, ...more.reviews.filter((r) => !reviews.some((x) => x.id === r.id))] });
    } finally {
      setLoadingMore(false);
    }
  };

  return (
    <div className="space-y-4">
      <section className="card p-4 sm:p-5 flex flex-col sm:flex-row gap-5 sm:items-center">
        <div className="text-center sm:w-36 shrink-0">
          <div className="text-4xl font-bold text-slate-900" data-testid="rating-avg">
            {summary.count ? summary.avg.toFixed(1) : '–'}
          </div>
          <Stars value={summary.avg} className="w-5 h-5" />
          <div className="text-xs text-slate-500 mt-1">{summary.count} đánh giá</div>
        </div>
        <ul className="flex-1 space-y-1.5" aria-label="Phân bố số sao">
          {[5, 4, 3, 2, 1].map((star) => {
            const n = summary.histogram[star - 1];
            return (
              <li key={star} className="flex items-center gap-2 text-xs text-slate-600">
                <span className="w-10 shrink-0">{star} sao</span>
                <span className="flex-1 h-2 rounded-full bg-slate-100 overflow-hidden">
                  <span className="block h-full bg-amber-400" style={{ width: `${summary.count ? (n / summary.count) * 100 : 0}%` }} />
                </span>
                <span className="w-6 text-right">{n}</span>
              </li>
            );
          })}
        </ul>
      </section>

      {isAdmin ? (
        <p className="text-xs text-slate-500 text-center">Quản trị viên không thể tự đánh giá trang của mình.</p>
      ) : (
        <form
          className="card p-4 sm:p-5 space-y-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (rating) void act(() => api.post(`/pages/${page.id}/reviews`, { rating, text: text.trim() }), mine ? 'Đã cập nhật đánh giá của bạn.' : 'Cảm ơn bạn đã đánh giá!');
          }}
        >
          <h3 className="section-title">{mine ? 'Đánh giá của bạn' : 'Đánh giá trang này'}</h3>
          <div role="radiogroup" aria-label="Số sao" className="flex gap-1">
            {[1, 2, 3, 4, 5].map((star) => (
              <button key={star} type="button" role="radio" aria-checked={rating === star} aria-label={`${star} sao`} onClick={() => setRating(star)} className="p-0.5">
                <Star className={`w-7 h-7 ${rating >= star ? 'fill-amber-400 text-amber-400' : 'text-slate-300 hover:text-amber-300'}`} />
              </button>
            ))}
          </div>
          <textarea rows={3} maxLength={1000} value={text} onChange={(e) => setText(e.target.value)} placeholder="Chia sẻ trải nghiệm của bạn (không bắt buộc)" aria-label="Nhận xét" className="input resize-none" />
          <div className="flex gap-2">
            <button type="submit" disabled={!rating || busy} className="btn-primary">
              {mine ? 'Cập nhật đánh giá' : 'Gửi đánh giá'}
            </button>
            {mine && (
              <button
                type="button"
                disabled={busy}
                onClick={async () => (await confirm('Xoá đánh giá của bạn?')) && void act(() => api.delete(`/pages/${page.id}/reviews`), 'Đã xoá đánh giá.')}
                className="btn-secondary !text-rose-600 hover:!bg-rose-50"
              >
                <Trash2 className="w-4 h-4" /> Xoá
              </button>
            )}
          </div>
        </form>
      )}

      {reviews.length === 0 ? (
        <EmptyState icon={Star} title="Chưa có đánh giá nào" description="Hãy là người đầu tiên chia sẻ cảm nhận về trang này." />
      ) : (
        <ul className="card divide-y divide-slate-100" aria-label="Danh sách đánh giá">
          {reviews.map((r) => (
            <li key={r.id} className="p-4 flex gap-3">
              <Avatar src={r.user.avatar} size="size-10" />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                  <span className="text-sm font-semibold text-slate-800">{r.user.name}</span>
                  {r.mine && <span className="text-[11px] font-semibold text-blue-600">Của bạn</span>}
                  <span className="text-xs text-slate-400">{timeAgo(r.updatedAt)}</span>
                </div>
                <Stars value={r.rating} />
                {r.text && <p className="mt-1 text-sm text-slate-700 whitespace-pre-line break-words">{r.text}</p>}
              </div>
            </li>
          ))}
        </ul>
      )}
      {reviews.length < summary.count && (
        <button onClick={() => void loadMore()} disabled={loadingMore} className="btn-secondary mx-auto block">
          Xem thêm đánh giá
        </button>
      )}
    </div>
  );
};
