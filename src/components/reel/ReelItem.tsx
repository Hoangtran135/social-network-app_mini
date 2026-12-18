import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Post } from '../../types';
import { CommentSection } from '../post/CommentSection';
import { PostContent } from '../post/PostContent';
import { AvatarFrame } from '../ui';
import { useReelPlayback } from './useReelPlayback';
import { ReelActions } from './ReelActions';

// MỘT reel trong trang Reels: video tự phát khi nằm trong khung nhìn (≥ 70%) và dừng khi rời đi; xem đủ ~1 giây thì tính 1 lượt xem
// (xem useReelPlayback.ts). Cột nút bên phải: thích, bình luận (mở ngăn kéo), lượt xem, sao chép liên kết, tiếng, báo cáo / xoá (ReelActions.tsx).

interface ReelItemProps {
  reel: Post;
  muted: boolean;
  onToggleMute: () => void;
  onDeleted: (id: string) => void;
}

export const ReelItem: React.FC<ReelItemProps> = ({ reel, muted, onToggleMute, onDeleted }) => {
  const { currentUser } = useAuth();
  const [showComments, setShowComments] = useState(false);
  const { rootRef, videoRef, playing, togglePlay } = useReelPlayback(reel.id);
  const isOwner = reel.author.id === currentUser?.id;

  return (
    <div
      ref={rootRef}
      id={`reel-${reel.id}`}
      className="relative h-full snap-start snap-always bg-black rounded-2xl overflow-hidden"
      data-testid="reel"
    >
      <video
        ref={videoRef}
        src={reel.video}
        loop
        muted={muted}
        playsInline
        preload="metadata"
        onClick={togglePlay}
        aria-label="Video reel"
        className="w-full h-full object-contain bg-black"
      />
      {!playing && !showComments && (
        <button
          onClick={togglePlay}
          aria-label="Phát video"
          className="absolute inset-0 m-auto size-16 rounded-full bg-black/50 text-white flex items-center justify-center text-2xl"
        >
          ▶
        </button>
      )}

      <div className="absolute inset-x-0 bottom-0 p-4 pr-16 bg-gradient-to-t from-black/70 to-transparent text-white">
        <Link to={`/profile/${reel.author.id}`} className="inline-flex items-center gap-2">
          <AvatarFrame frame={reel.author.avatarFrame}>
            <img src={reel.author.avatar} alt="" className="size-9 rounded-full object-cover border-2 border-white" />
          </AvatarFrame>
          <span className="text-sm font-semibold">{reel.author.name}</span>
        </Link>
        {reel.content && <PostContent text={reel.content} className="mt-2 text-sm text-white [&_a]:text-sky-300 line-clamp-3" />}
      </div>

      <ReelActions
        reel={reel}
        isOwner={isOwner}
        muted={muted}
        onToggleMute={onToggleMute}
        onOpenComments={() => setShowComments(true)}
        onDeleted={onDeleted}
      />

      {showComments && (
        <div
          role="dialog"
          aria-label="Bình luận reel"
          className="absolute inset-x-0 bottom-0 max-h-[75%] overflow-y-auto bg-white text-slate-900 rounded-t-2xl shadow-2xl animate-pop"
        >
          <div className="sticky top-0 z-10 bg-white flex items-center justify-between px-4 py-3 border-b border-slate-100">
            <h3 className="section-title">Bình luận</h3>
            <button
              onClick={() => setShowComments(false)}
              aria-label="Đóng bình luận"
              className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
          <CommentSection post={reel} canManage={isOwner} />
        </div>
      )}
    </div>
  );
};
