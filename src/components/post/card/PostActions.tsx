import React, { useState } from 'react';
import { Bookmark, MessageCircle, Share2, ThumbsUp } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useSocial } from '../../../context/SocialContext';
import { useClickOutside } from '../../../hooks/useClickOutside';
import { useReactionPicker } from '../../../hooks/useReactionPicker';
import { Post } from '../../../types';
import { REACTIONS, REACTION_TYPES } from '../../../utils/reactions';
import { MenuItem } from './MenuItem';
import { PostCardDialog } from './PostCardDialogs';

// Hàng nút dưới bài viết: Thích (rê chuột / nhấn giữ để chọn cảm xúc khác), Bình luận, Chia sẻ, Lưu.
// Bài trong nhóm không chia sẻ / lưu được (chỉ xem được trong trang nhóm).

const ACTION_BUTTON = 'py-2 rounded-xl flex items-center justify-center gap-1.5 sm:gap-2 hover:bg-slate-100';

interface ReactionButtonProps {
  post: Post;
}

/** Nút Thích kèm bảng chọn cảm xúc. Bấm nhanh: chưa thả thì thả "Thích", đã thả thì bấm lại để bỏ (server tự xử lý). */
const ReactionButton: React.FC<ReactionButtonProps> = ({ post }) => {
  const { currentUser } = useAuth();
  const { toggleReaction } = useSocial();
  const picker = useReactionPicker();
  const pickerRef = useClickOutside(() => picker.close());
  const myReaction = post.reactions.find((reaction) => reaction.userId === currentUser?.id);

  const quickReact = () => {
    if (picker.consumeLongPress()) return; // đây chỉ là lúc nhả tay sau khi nhấn giữ để mở bảng cảm xúc
    toggleReaction(post.id, myReaction?.type || 'like');
  };

  return (
    <div className="flex-1 relative" ref={pickerRef} {...picker.containerProps}>
      {picker.open && (
        <div className="animate-pop absolute -top-12 left-2 bg-white rounded-full px-2.5 py-1.5 shadow-2xl border border-slate-200 flex gap-2 z-40">
          {REACTION_TYPES.map((type) => (
            <button
              key={type}
              title={REACTIONS[type].label}
              aria-label={REACTIONS[type].label}
              onClick={() => {
                picker.close();
                toggleReaction(post.id, type);
              }}
              className="text-xl hover:scale-125 transition-transform"
            >
              {REACTIONS[type].emoji}
            </button>
          ))}
        </div>
      )}
      <button
        {...picker.buttonProps}
        onClick={quickReact}
        className={`w-full ${ACTION_BUTTON} select-none ${myReaction ? REACTIONS[myReaction.type].color : ''}`}
      >
        {myReaction ? (
          `${REACTIONS[myReaction.type].emoji} ${REACTIONS[myReaction.type].label}`
        ) : (
          <>
            <ThumbsUp className="w-4 h-4" /> Thích
          </>
        )}
      </button>
    </div>
  );
};

interface ShareButtonProps {
  onOpenDialog: (dialog: PostCardDialog) => void;
}

/** Nút Chia sẻ: mở menu chọn chia sẻ lên trang cá nhân hoặc gửi qua tin nhắn. */
const ShareButton: React.FC<ShareButtonProps> = ({ onOpenDialog }) => {
  const [open, setOpen] = useState(false);
  const menuRef = useClickOutside(() => setOpen(false));
  const choose = (dialog: PostCardDialog) => () => {
    setOpen(false);
    onOpenDialog(dialog);
  };
  return (
    <div className="relative flex-1" ref={menuRef}>
      <button onClick={() => setOpen(!open)} className={`w-full ${ACTION_BUTTON}`}>
        <Share2 className="w-4 h-4" /> Chia sẻ
      </button>
      {open && (
        <div className="animate-pop absolute bottom-full mb-1 right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 w-60 bg-white rounded-xl shadow-xl border border-slate-200 py-1.5 z-20 text-xs">
          <MenuItem icon={Share2} label="Chia sẻ lên trang cá nhân" onClick={choose('share')} />
          <MenuItem icon={MessageCircle} label="Gửi qua tin nhắn" onClick={choose('sendToFriend')} />
        </div>
      )}
    </div>
  );
};

interface PostActionsProps {
  post: Post;
  commentsOpen: boolean;
  onToggleComments: () => void;
  onOpenDialog: (dialog: PostCardDialog) => void;
}

export const PostActions: React.FC<PostActionsProps> = ({ post, commentsOpen, onToggleComments, onOpenDialog }) => {
  const { toggleSavePost } = useSocial();
  const isGroupPost = !!post.groupId;
  const hasStats = post.reactions.length > 0 || post.commentsCount > 0 || post.sharesCount > 0;
  const saveLabel = post.isSaved ? 'Bỏ lưu bài viết' : 'Lưu bài viết';

  return (
    <div className={`px-2 py-1 flex text-slate-600 font-semibold text-xs sm:text-sm ${hasStats ? '' : 'border-t border-slate-100'}`}>
      <ReactionButton post={post} />
      <button onClick={onToggleComments} aria-expanded={commentsOpen} className={`flex-1 ${ACTION_BUTTON}`}>
        <MessageCircle className="w-4 h-4" /> Bình luận
      </button>
      {!isGroupPost && <ShareButton onOpenDialog={onOpenDialog} />}
      {!isGroupPost && (
        <button
          onClick={() => toggleSavePost(post.id)}
          title={post.isSaved ? 'Bỏ lưu' : 'Lưu bài viết'}
          aria-label={saveLabel}
          aria-pressed={!!post.isSaved}
          className={`px-3 py-2 rounded-xl hover:bg-slate-100 ${post.isSaved ? 'text-amber-500' : ''}`}
        >
          <Bookmark className={`w-4 h-4 ${post.isSaved ? 'fill-current' : ''}`} />
        </button>
      )}
    </div>
  );
};
