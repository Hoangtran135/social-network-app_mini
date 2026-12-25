import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Sparkles } from 'lucide-react';
import { useOutletContext } from 'react-router-dom';
import { useSocial } from '../../context/SocialContext';
import { EmptyState, ErrorState, PostSkeleton } from '../ui';
import { PostCard } from './PostCard';
import { FriendSuggestionsStrip, ReelsStrip } from './FeedStrips';

const STRIP_EVERY = 20; // cứ 20 bài lại chen một dải
const REELS_AFTER = 4; // dải Reels sau bài thứ 4, 24, 44...
const PEOPLE_AFTER = 12; // dải "Những người bạn có thể biết" sau bài thứ 12, 32, 52...

/** Sau bài thứ `count` (đếm từ 1) có chen dải bắt đầu ở vị trí `first` không. */
function stripAfter(count: number, first: number) {
  return count >= first && (count - first) % STRIP_EVERY === 0;
}

// Bảng tin ở trang chủ: MỘT danh sách trộn chung bài của bạn bè, người và trang bạn theo dõi, nhóm bạn tham gia, bài của chính bạn
// và bài theo sở thích. Server xếp theo sở thích (chủ đề đã chọn, bài hay thích / chia sẻ gần đây), quan hệ, độ mới, tương tác,
// cộng thêm một chút ngẫu nhiên cho bảng tin đỡ nhàm. Mỗi loại bài hiện một kiểu (xem PostHeader); lý do bài hiện ở đây
// nằm trong mục "Vì sao tôi thấy bài này?" của menu "..." trên thẻ bài. Thỉnh thoảng chen dải Reels và "Những người bạn có thể biết".
// Cuộn gần tới cuối thì tự tải thêm (cuộn vô hạn), kèm nút "Xem thêm" dự phòng.

export const ForYouFeed: React.FC = () => {
  const { forYouPosts, forYouStatus, hasMoreForYou, loadForYou } = useSocial();
  const openCreatePost = useOutletContext<() => void>(); // mở hộp thoại đăng bài (do layout truyền xuống)
  const [loadingMore, setLoadingMore] = useState(false);
  const loadingRef = useRef(false); // cờ đổi ngay lập tức (state phải đợi lần vẽ sau) → cuộn liên tục cũng chỉ tải 1 lần
  useEffect(() => {
    loadForYou(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải trang đầu một lần khi mở bảng tin
  }, []);

  /** Tải trang kế (bỏ qua nếu đang tải dở hoặc đã hết bài). */
  const loadMore = async () => {
    if (loadingRef.current || !hasMoreForYou) return;
    loadingRef.current = true;
    setLoadingMore(true);
    await loadForYou();
    loadingRef.current = false;
    setLoadingMore(false);
  };

  // Cuộn vô hạn: thẻ div rỗng ở cuối danh sách; khi nó sắp hiện trên màn hình (cách 400px) thì tải thêm
  const endRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef(loadMore);
  loadMoreRef.current = loadMore;
  useEffect(() => {
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMoreRef.current();
      },
      { rootMargin: '400px' }
    );
    if (endRef.current) observer.observe(endRef.current);
    return () => observer.disconnect();
  }, [forYouStatus]);

  if (forYouStatus === 'loading') return <PostSkeleton count={3} />;
  if (forYouStatus === 'error') return <ErrorState title="Không tải được bảng tin" onRetry={() => loadForYou(true)} />;
  if (forYouPosts.length === 0) {
    return (
      <EmptyState
        icon={Sparkles}
        title="Chưa có bài viết nào"
        description="Hãy kết bạn, theo dõi vài người hoặc đăng bài đầu tiên của bạn."
      >
        <button onClick={openCreatePost} className="btn-primary">
          + Đăng bài ngay
        </button>
      </EmptyState>
    );
  }

  return (
    <>
      {forYouPosts.map((post, index) => (
        <React.Fragment key={post.id}>
          <PostCard post={post} />
          {stripAfter(index + 1, REELS_AFTER) && <ReelsStrip />}
          {stripAfter(index + 1, PEOPLE_AFTER) && <FriendSuggestionsStrip />}
        </React.Fragment>
      ))}
      <div ref={endRef} />
      {loadingMore && <Loader2 className="w-5 h-5 animate-spin mx-auto my-6 text-slate-400" aria-label="Đang tải thêm" />}
      {hasMoreForYou && !loadingMore && (
        <button onClick={loadMore} className="btn-secondary mx-auto block mb-6">
          Xem thêm bài viết
        </button>
      )}
      {!hasMoreForYou && <p className="text-center text-xs text-slate-400 py-6">Bạn đã xem hết bài viết.</p>}
    </>
  );
};
