import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import { useSocial } from '../../../context/SocialContext';
import { useClickOutside } from '../../../hooks/useClickOutside';
import { useReactionPicker } from '../../../hooks/useReactionPicker';
import { Comment } from '../../../types';
import { REACTIONS, REACTION_TYPES } from '../../../utils/reactions';
import { reactionsOf } from './sortComments';

interface CommentReactionButtonProps {
  postId: string;
  comment: Comment;
}

/** Nút "Thích" của bình luận: bấm nhanh để thích / bỏ thích; rê chuột hoặc nhấn giữ để chọn cảm xúc khác. */
export const CommentReactionButton: React.FC<CommentReactionButtonProps> = ({ postId, comment }) => {
  const { currentUser } = useAuth();
  const { reactToComment } = useSocial();
  const picker = useReactionPicker();
  const pickerRef = useClickOutside(() => picker.close());
  const myReaction = reactionsOf(comment).find((reaction) => reaction.userId === currentUser?.id)?.type;

  const quickReact = () => {
    if (picker.consumeLongPress()) return; // đây chỉ là lúc nhả tay sau khi nhấn giữ để mở bảng cảm xúc
    reactToComment(postId, comment.id, myReaction ?? 'like');
  };

  return (
    <div className="relative" ref={pickerRef} {...picker.containerProps}>
      {picker.open && (
        <div className="animate-pop absolute bottom-full mb-1 left-0 bg-white rounded-full px-2 py-1 shadow-xl border border-slate-200 flex gap-1.5 z-30">
          {REACTION_TYPES.map((type) => (
            <button
              key={type}
              title={REACTIONS[type].label}
              aria-label={`${REACTIONS[type].label} (bình luận)`}
              onClick={() => {
                picker.close();
                reactToComment(postId, comment.id, type);
              }}
              className="text-lg hover:scale-125 transition-transform"
            >
              {REACTIONS[type].emoji}
            </button>
          ))}
        </div>
      )}
      <button {...picker.buttonProps} onClick={quickReact} className={myReaction ? REACTIONS[myReaction].color : 'hover:underline'}>
        {myReaction ? `${REACTIONS[myReaction].emoji} ${REACTIONS[myReaction].label}` : 'Thích'}
      </button>
    </div>
  );
};
