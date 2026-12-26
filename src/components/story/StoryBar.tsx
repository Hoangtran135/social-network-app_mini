import React, { useEffect, useRef, useState } from 'react';
import { Plus } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { useAuth } from '../../context/AuthContext';
import { StoryViewer } from './StoryViewer';

// Thanh story ngang ở đầu bảng tin: thẻ "Tạo tin" + mỗi story một thẻ.
// Bấm vào một story để mở trình xem; viền xanh = chưa xem, viền xám = đã xem.
// Chưa có story nào → không hiện thanh (nút "Tạo tin" nằm trong ô đăng bài, xem FeedPage) cho đầu bảng tin gọn.
// Lướt ngang tới gần cuối thì tự tải thêm (mỗi lần một trang), không tải hết ngay từ đầu.
// onCreate: mở hộp thoại tạo tin (hộp thoại do FeedPage giữ, dùng chung với nút trong ô đăng bài).

interface StoryBarProps {
  onCreate: () => void;
}

export const StoryBar: React.FC<StoryBarProps> = ({ onCreate }) => {
  const { stories, hasMoreStories, loadMoreStories } = useSocial();
  const { currentUser } = useAuth();
  const [viewingIndex, setViewingIndex] = useState<number | null>(null);

  // Thẻ xám ở cuối thanh: khi nó sắp hiện ra (cách 300px) thì tải thêm. Tải xong danh sách dài ra → quan sát lại từ đầu.
  const barRef = useRef<HTMLDivElement>(null);
  const endRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!endRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) loadMoreStories();
      },
      { root: barRef.current, rootMargin: '0px 300px' }
    );
    observer.observe(endRef.current);
    return () => observer.disconnect();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- loadMoreStories được tạo mới mỗi lần render, chỉ cần bản mới khi danh sách đổi
  }, [stories.length, hasMoreStories]);

  if (stories.length === 0) return null;

  return (
    <div ref={barRef} className="mb-4 flex gap-2.5 overflow-x-auto no-scrollbar pb-1 -mx-3 px-3 sm:mx-0 sm:px-0">
      <button onClick={onCreate} className="card w-28 h-44 shrink-0 flex flex-col items-center justify-center gap-3 hover:shadow-md transition">
        <span className="relative">
          <img src={currentUser?.avatar} alt="" className="size-14 rounded-full object-cover bg-slate-100 border border-slate-200" />
          <span className="absolute -bottom-1 -right-1 size-6 rounded-full bg-blue-600 text-white border-2 border-white flex items-center justify-center">
            <Plus className="w-3.5 h-3.5" />
          </span>
        </span>
        <span className="text-xs font-semibold text-slate-800">Tạo tin</span>
      </button>

      {stories.map((story, index) => {
        const viewed = story.viewers.some((v) => v.userId === currentUser?.id);
        return (
          <button
            key={story.id}
            type="button"
            aria-label={`Xem tin của ${story.user.name}`}
            onClick={() => setViewingIndex(index)}
            className="relative w-28 h-44 rounded-xl overflow-hidden shrink-0 text-left hover:brightness-95 transition"
          >
            {story.type === 'text' ? (
              <div className={`w-full h-full bg-gradient-to-br ${story.backgroundGradient} flex items-center justify-center p-3 text-center text-white text-xs font-semibold`}>
                {story.textContent}
              </div>
            ) : (
              <img src={story.mediaUrl} alt="" loading="lazy" className="w-full h-full object-cover" />
            )}
            <div className="absolute inset-0 bg-gradient-to-b from-black/30 via-transparent to-black/60" />
            <img
              src={story.user.avatar}
              alt=""
              className={`absolute top-2.5 left-2.5 w-9 h-9 rounded-full object-cover border-2 ${viewed ? 'border-slate-400' : 'border-blue-500'}`}
            />
            <span className="absolute bottom-2.5 inset-x-2 text-xs font-semibold text-white truncate">{story.user.name}</span>
          </button>
        );
      })}

      {hasMoreStories && <div ref={endRef} role="status" aria-label="Đang tải thêm tin" className="w-28 h-44 shrink-0 rounded-xl bg-slate-200 animate-pulse" />}

      {viewingIndex !== null && <StoryViewer startIndex={viewingIndex} onClose={() => setViewingIndex(null)} />}
    </div>
  );
};
