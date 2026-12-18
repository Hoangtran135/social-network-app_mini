import React, { useEffect, useState } from 'react';
import { Compass, HelpCircle, Lightbulb, Sparkles } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { topicLabel } from '../../utils/topics';
import { EmptyState, ErrorState, PostSkeleton } from '../ui';
import { PostCard } from './PostCard';

// Bảng tin "Dành cho bạn": bài được server xếp theo độ hợp với SỞ THÍCH của bạn (chủ đề đã chọn, bài bạn hay thích / bình luận),
// quan hệ với tác giả, độ mới và tương tác. Mỗi bài trùng sở thích có dòng "Vì bạn quan tâm …".

interface WhyButtonProps {
  reasons: string[];
}

/** "Vì sao tôi thấy bài này?": bấm để xem các lý do server dùng để gợi ý bài. */
const WhyButton: React.FC<WhyButtonProps> = ({ reasons }) => {
  const [open, setOpen] = useState(false);
  return (
    <span className="relative inline-block ml-auto">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-expanded={open}
        className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400 hover:text-slate-600"
      >
        <HelpCircle className="w-3.5 h-3.5" /> Vì sao tôi thấy bài này?
      </button>
      {open && (
        <ul
          role="list"
          aria-label="Lý do gợi ý"
          className="animate-pop absolute right-0 top-full mt-1 z-20 w-64 bg-white rounded-xl shadow-xl border border-slate-200 p-3 space-y-1 text-xs text-slate-700"
        >
          {reasons.map((r) => (
            <li key={r}>• {r}</li>
          ))}
        </ul>
      )}
    </span>
  );
};

export const ForYouFeed: React.FC = () => {
  const { forYouPosts, forYouStatus, hasMoreForYou, loadForYou } = useSocial();
  useEffect(() => {
    void loadForYou(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải trang đầu một lần khi mở tab "Dành cho bạn"
  }, []);

  if (forYouStatus === 'loading') return <PostSkeleton count={3} />;
  if (forYouStatus === 'error') return <ErrorState title="Không tải được bài viết gợi ý" onRetry={() => loadForYou(true)} />;
  if (forYouPosts.length === 0) {
    return (
      <EmptyState
        icon={Sparkles}
        title="Chưa có gợi ý nào"
        description="Hãy chọn chủ đề quan tâm ở Cài đặt → Chỉnh sửa trang cá nhân, thích và bình luận vài bài để chúng tôi hiểu bạn hơn."
      />
    );
  }

  return (
    <>
      {forYouPosts.map((post) => (
        <div key={post.id}>
          {!!post.why?.length && (
            <div className="flex items-center mb-1.5 px-1">
              <WhyButton reasons={post.why} />
            </div>
          )}
          {post.exploration && (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-violet-600 mb-1.5 px-1">
              <Compass className="w-3.5 h-3.5" /> Khám phá chủ đề mới{post.topics?.length ? `: ${post.topics.map(topicLabel).join(', ')}` : ''}
            </p>
          )}
          {!!post.matchedTopics?.length && !post.exploration && (
            <p className="flex items-center gap-1.5 text-xs font-semibold text-amber-600 mb-1.5 px-1">
              <Lightbulb className="w-3.5 h-3.5" /> Vì bạn quan tâm {post.matchedTopics.map(topicLabel).join(', ')}
            </p>
          )}
          <PostCard post={post} />
        </div>
      ))}
      {hasMoreForYou ? (
        <button onClick={() => loadForYou()} className="btn-secondary mx-auto block mb-6">
          Xem thêm bài viết
        </button>
      ) : (
        <p className="text-center text-xs text-slate-400 py-6">Bạn đã xem hết bài viết gợi ý.</p>
      )}
    </>
  );
};
