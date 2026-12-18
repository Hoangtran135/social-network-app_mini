import React from 'react';
import { Eye } from 'lucide-react';
import { Story } from '../../../types';
import { timeAgo } from '../../../utils/format';

interface StoryOwnerPanelProps {
  story: Story;
  showViewers: boolean;
  onToggleViewers: () => void;
}

/** Phần dưới story CỦA MÌNH: số người đã xem (bấm để xem danh sách) và các cảm xúc nhận được. */
export const StoryOwnerPanel: React.FC<StoryOwnerPanelProps> = ({
  story,
  showViewers,
  onToggleViewers,
}) => {
  const reactions = story.reactions || [];
  /** Cảm xúc mà một người xem đã thả (không có thì undefined). */
  const emojiOf = (userId: string) => reactions.find((reaction) => reaction.userId === userId)?.emoji;

  return (
    <>
      <button onClick={onToggleViewers} className="flex items-center gap-1.5 px-3 py-1.5 bg-white/20 rounded-full text-xs font-semibold">
        <Eye className="w-4 h-4" /> {story.viewers.length} người đã xem
      </button>
      {reactions.length > 0 && (
        <p className="text-sm" title="Cảm xúc nhận được">
          {reactions.map((reaction) => reaction.emoji).join(' ')}{' '}
          <span className="text-xs text-white/70">· {reactions.length} cảm xúc</span>
        </p>
      )}
      {showViewers && story.viewers.length === 0 && <p className="text-xs text-white/60">Chưa có ai xem tin này.</p>}
      {showViewers &&
        story.viewers.map((viewer) => (
          <div key={viewer.userId} className="flex items-center gap-2 text-xs">
            <img src={viewer.avatar} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />
            {viewer.userName}
            {emojiOf(viewer.userId) && <span>{emojiOf(viewer.userId)}</span>}
            <span className="ml-auto text-white/60">{timeAgo(viewer.viewedAt)}</span>
          </div>
        ))}
    </>
  );
};
