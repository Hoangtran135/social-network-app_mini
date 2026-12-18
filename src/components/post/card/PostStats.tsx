import React from 'react';
import { Post } from '../../../types';
import { REACTIONS } from '../../../utils/reactions';

interface PostStatsProps {
  post: Post;
  onToggleComments: () => void;
}

/** Dòng số liệu dưới nội dung bài: "👍❤️ 12" bên trái, "5 bình luận · 2 lượt chia sẻ" bên phải. Không có gì thì không hiện. */
export const PostStats: React.FC<PostStatsProps> = ({ post, onToggleComments }) => {
  const reactionCount = post.reactions.length;
  const { commentsCount, sharesCount } = post;
  if (reactionCount === 0 && commentsCount === 0 && sharesCount === 0) return null;

  // Tối đa 3 loại cảm xúc khác nhau, vd "👍❤️😂"
  const reactionTypes = [...new Set(post.reactions.map((reaction) => reaction.type))];
  const emojis = reactionTypes.slice(0, 3).map((type) => REACTIONS[type].emoji).join('');

  return (
    <div className="px-5 py-2.5 flex items-center justify-between gap-3 text-xs text-slate-500 border-b border-slate-100">
      <span>{reactionCount > 0 && `${emojis} ${reactionCount}`}</span>
      <span className="text-right">
        {commentsCount > 0 && (
          <button onClick={onToggleComments} className="tap-area hover:underline">
            {commentsCount} bình luận
          </button>
        )}
        {commentsCount > 0 && sharesCount > 0 && ' · '}
        {sharesCount > 0 && `${sharesCount} lượt chia sẻ`}
      </span>
    </div>
  );
};
