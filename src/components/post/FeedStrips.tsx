import React, { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, Clapperboard, UserPlus, Users, X } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { Post } from '../../types';
import { useFriendSuggestions } from '../friends/useFriendSuggestions';

// Hai "dải cuộn ngang" chen giữa các bài trên bảng tin (giống mạng xã hội lớn):
//   ReelsStrip              — vài reel mới, bấm vào mở đúng reel đó ở mục Reels
//   FriendSuggestionsStrip  — "Những người bạn có thể biết": Thêm bạn bè, X để bỏ qua, "Xem tất cả" mở tab Gợi ý
// Không có dữ liệu (chưa có reel / hết gợi ý) thì dải tự ẩn.

interface StripShellProps {
  icon: React.ElementType;
  title: string;
  label: string; // tên vùng cho trình đọc màn hình
  footer?: React.ReactNode;
  children: React.ReactNode;
}

/** Khung chung: tiêu đề, hàng thẻ cuộn ngang có nút mũi tên sang phải (máy tính), chân dải. */
const StripShell: React.FC<StripShellProps> = ({ icon: Icon, title, label, footer, children }) => {
  const rowRef = useRef<HTMLDivElement>(null);
  const scrollRight = () => rowRef.current?.scrollBy({ left: 320, behavior: 'smooth' });
  return (
    <section aria-label={label} className="card p-4 mb-4">
      <h2 className="flex items-center gap-2 text-sm font-bold text-slate-800 mb-3">
        <Icon className="w-4 h-4 text-blue-600" /> {title}
      </h2>
      <div className="relative">
        <div ref={rowRef} className="flex gap-3 overflow-x-auto snap-x pb-1 [scrollbar-width:none]">
          {children}
        </div>
        <button
          aria-label="Xem thêm bên phải"
          onClick={scrollRight}
          className="max-sm:hidden absolute right-1 top-1/2 -translate-y-1/2 p-2 rounded-full bg-white/90 shadow-md border border-slate-200 text-slate-600 hover:bg-white"
        >
          <ChevronRight className="w-5 h-5" />
        </button>
      </div>
      {footer}
    </section>
  );
};

/** Dải Reels: tải 10 reel đầu (server đã xếp theo độ phù hợp). */
export const ReelsStrip: React.FC = () => {
  const { loadReels } = useSocial();
  const [reels, setReels] = useState<Post[]>([]);

  useEffect(() => {
    const load = async () => {
      const list = await loadReels(0, 10);
      if (list) setReels(list);
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải một lần khi dải hiện ra
  }, []);

  if (reels.length === 0) return null;
  return (
    <StripShell icon={Clapperboard} title="Reels" label="Reels">
      {reels.map((reel) => (
        <Link
          key={reel.id}
          to={`/reels?reel=${reel.id}`}
          aria-label={`Reel của ${reel.author.name}`}
          className="relative shrink-0 snap-start w-32 h-52 rounded-xl overflow-hidden bg-slate-900"
        >
          {reel.video && <video src={reel.video} muted preload="metadata" className="w-full h-full object-cover" />}
          <div className="absolute inset-x-0 bottom-0 p-2 bg-gradient-to-t from-black/70 to-transparent">
            <div className="flex items-center gap-1.5 text-white text-[11px] font-semibold">
              <img src={reel.author.avatar} alt="" className="w-5 h-5 rounded-full object-cover border border-white" />
              <span className="truncate">{reel.author.name}</span>
            </div>
          </div>
        </Link>
      ))}
    </StripShell>
  );
};

/** Dải "Những người bạn có thể biết". */
export const FriendSuggestionsStrip: React.FC = () => {
  const { sendFriendRequest } = useSocial();
  const { users } = useFriendSuggestions();
  const [dismissedIds, setDismissedIds] = useState<string[]>([]);
  const visible = users.filter((user) => !dismissedIds.includes(user.id)).slice(0, 10);

  if (visible.length === 0) return null;
  return (
    <StripShell
      icon={Users}
      title="Những người bạn có thể biết"
      label="Những người bạn có thể biết"
      footer={
        <Link to="/friends?tab=suggestions" className="block mt-3 text-center text-sm font-semibold text-blue-600 hover:underline">
          Xem tất cả
        </Link>
      }
    >
      {visible.map((user) => (
        <div key={user.id} className="relative shrink-0 snap-start w-40 rounded-xl border border-slate-200 overflow-hidden bg-white">
          <button
            aria-label={`Bỏ qua ${user.name}`}
            onClick={() => setDismissedIds((ids) => [...ids, user.id])}
            className="absolute top-1.5 right-1.5 p-1 rounded-full bg-slate-900/60 text-white hover:bg-slate-900/80"
          >
            <X className="w-3.5 h-3.5" />
          </button>
          <Link to={`/profile/${user.id}`}>
            <img src={user.avatar} alt="" className="w-full h-32 object-cover bg-slate-100" />
          </Link>
          <div className="p-2.5">
            <Link to={`/profile/${user.id}`} className="block font-semibold text-sm text-slate-800 truncate hover:underline">
              {user.name}
            </Link>
            <p className="text-[11px] text-slate-500 truncate h-4">{user.suggestionReasons?.[0] ?? ''}</p>
            <button onClick={() => sendFriendRequest(user)} className="btn-secondary w-full mt-2 text-xs">
              <UserPlus className="w-3.5 h-3.5" /> Thêm bạn bè
            </button>
          </div>
        </div>
      ))}
    </StripShell>
  );
};
