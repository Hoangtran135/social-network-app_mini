import React from 'react';
import { Eye, Flag, Heart, Link2, MessageCircle, Trash2, Volume2, VolumeX } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { useCopyPostLink } from '../../hooks/useCopyPostLink';
import { Post } from '../../types';
import { formatCount } from '../../utils/format';
import { ReportButton } from '../common/SystemReport';

const ROUND_BUTTON = 'size-11 rounded-full bg-black/40 flex items-center justify-center';

interface ReelActionsProps {
  reel: Post;
  isOwner: boolean;
  muted: boolean;
  onToggleMute: () => void;
  onOpenComments: () => void;
  onDeleted: (id: string) => void;
}

/** Cột nút bên phải reel: thích, bình luận, lượt xem, sao chép liên kết, bật / tắt tiếng, báo cáo (reel người khác) hoặc xoá (reel của mình). */
export const ReelActions: React.FC<ReelActionsProps> = ({ reel, isOwner, muted, onToggleMute, onOpenComments, onDeleted }) => {
  const { currentUser } = useAuth();
  const { toggleReaction, deletePost } = useSocial();
  const copyPostLink = useCopyPostLink();
  const confirm = useConfirm();
  const myReaction = reel.reactions.find((reaction) => reaction.userId === currentUser?.id);
  const views = reel.viewsCount ?? 0;

  const remove = async () => {
    if (!(await confirm('Xoá Reel này?'))) return;
    const ok = await deletePost(reel.id);
    if (ok) onDeleted(reel.id); // xoá lỗi (đã có toast) thì giữ reel lại
  };

  return (
    <div className="absolute right-2 bottom-4 flex flex-col items-center gap-4 text-white">
      <button
        onClick={() => toggleReaction(reel.id, myReaction?.type || 'like')}
        aria-label={myReaction ? 'Bỏ thích' : 'Thích'}
        aria-pressed={!!myReaction}
        className="flex flex-col items-center gap-0.5"
      >
        <span className={`${ROUND_BUTTON} ${myReaction ? 'text-rose-500' : ''}`}>
          <Heart className={`w-6 h-6 ${myReaction ? 'fill-current' : ''}`} />
        </span>
        <span className="text-xs font-semibold">{formatCount(reel.reactions.length)}</span>
      </button>
      <button onClick={onOpenComments} aria-label="Bình luận" className="flex flex-col items-center gap-0.5">
        <span className={ROUND_BUTTON}>
          <MessageCircle className="w-6 h-6" />
        </span>
        <span className="text-xs font-semibold">{formatCount(reel.commentsCount)}</span>
      </button>
      <div className="flex flex-col items-center gap-0.5" title="Lượt xem">
        <span className={ROUND_BUTTON}>
          <Eye className="w-6 h-6" />
        </span>
        <span className="text-xs font-semibold" aria-label={`${views} lượt xem`}>
          {formatCount(views)}
        </span>
      </div>
      <button onClick={() => copyPostLink(reel)} aria-label="Sao chép liên kết reel" className={ROUND_BUTTON}>
        <Link2 className="w-6 h-6" />
      </button>
      <button onClick={onToggleMute} aria-label={muted ? 'Bật tiếng' : 'Tắt tiếng'} className={ROUND_BUTTON}>
        {muted ? <VolumeX className="w-6 h-6" /> : <Volume2 className="w-6 h-6" />}
      </button>
      {!isOwner && (
        <ReportButton targetType="post" targetId={reel.id} label="Báo cáo reel" className={ROUND_BUTTON}>
          <Flag className="w-6 h-6" />
        </ReportButton>
      )}
      {isOwner && (
        <button onClick={remove} aria-label="Xoá reel" className={ROUND_BUTTON}>
          <Trash2 className="w-5 h-5" />
        </button>
      )}
    </div>
  );
};
