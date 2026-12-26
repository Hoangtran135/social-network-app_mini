import React, { useEffect, useState } from 'react';
import { Trash2, X } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { timeAgo } from '../../utils/format';
import { useStoryPlayer } from './viewer/useStoryPlayer';
import { StoryProgressBars } from './viewer/StoryProgressBars';
import { StoryOwnerPanel } from './viewer/StoryOwnerPanel';
import { StoryReplyPanel } from './viewer/StoryReplyPanel';

// Trình xem story toàn màn hình: mỗi story hiện 5 giây rồi tự chuyển sang story sau (giữ chuột để tạm dừng),
// bấm nửa trái / phải để lùi / tiến. Story của mình: xem ai đã xem, xoá. Story người khác: thả cảm xúc hoặc trả lời
// (gửi thành tin nhắn cho người đăng). Các phần con nằm trong thư mục viewer/.

const LOAD_MORE_BEFORE_END = 3; // còn 3 story nữa là hết thì tải thêm

interface StoryViewerProps {
  startIndex: number;
  onClose: () => void;
}

export const StoryViewer: React.FC<StoryViewerProps> = ({ startIndex, onClose }) => {
  const { stories: allStories, hasMoreStories, loadMoreStories, viewStory, deleteStory } = useSocial();
  const { currentUser } = useAuth();
  const confirm = useConfirm();
  // Danh sách story đang xem được chốt lúc mở: có story mới đăng trong lúc xem thì không làm nhảy sang story khác
  const [viewingIds, setViewingIds] = useState(() => allStories.map((story) => story.id));
  const stories = viewingIds
    .map((id) => allStories.find((story) => story.id === id))
    .filter((story) => story !== undefined); // story vừa bị xoá thì bỏ qua

  const [holding, setHolding] = useState(false); // đang giữ chuột / ngón tay trên story
  const [typing, setTyping] = useState(false); // đang gõ trả lời
  const [showViewers, setShowViewers] = useState(false);
  const paused = holding || typing || showViewers; // giữ, đang gõ hoặc đang xem danh sách người xem thì tạm dừng
  const player = useStoryPlayer(stories.length, startIndex, paused, onClose);
  useEscapeKey(onClose);

  const story = stories[player.index];

  // Sang story mới: tính lại tiến trình từ 0 và báo server là đã xem. Hết story (vd vừa xoá cái cuối) thì đóng.
  useEffect(() => {
    if (!story) {
      onClose();
      return;
    }
    player.resetProgress();
    viewStory(story.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy khi chuyển sang story khác
  }, [story?.id]);

  // Xem gần hết thì tải thêm story, nối vào cuối danh sách đang xem
  const nearEnd = player.index >= stories.length - LOAD_MORE_BEFORE_END;
  useEffect(() => {
    if (!nearEnd || !hasMoreStories) return;
    const loadMore = async () => {
      const more = await loadMoreStories();
      setViewingIds((ids) => [...new Set([...ids, ...more.map((item) => item.id)])]);
    };
    loadMore();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải khi vừa tới gần cuối danh sách
  }, [nearEnd, viewingIds.length]);

  if (!story) return null;
  const isMine = story.user.id === currentUser?.id;

  const remove = async () => {
    if (await confirm('Xoá Story này?')) deleteStory(story.id);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Xem tin"
      className="fixed inset-0 z-50 bg-black/95 flex items-center justify-center sm:p-4 select-none"
    >
      <div className="absolute top-6 right-3 sm:top-4 sm:right-4 z-40 flex gap-2 text-white">
        {isMine && (
          <button aria-label="Xoá tin" onClick={remove} className="p-2.5 rounded-full bg-white/10 hover:bg-rose-500">
            <Trash2 className="w-5 h-5" />
          </button>
        )}
        <button aria-label="Đóng" onClick={onClose} className="p-2.5 rounded-full bg-white/10 hover:bg-white/20">
          <X className="w-6 h-6" />
        </button>
      </div>

      <div
        onMouseDown={() => setHolding(true)}
        onMouseUp={() => setHolding(false)}
        onMouseLeave={() => setHolding(false)}
        onTouchStart={() => setHolding(true)}
        onTouchEnd={() => setHolding(false)}
        className="w-full max-w-sm h-[100dvh] sm:h-[85dvh] bg-slate-900 sm:rounded-2xl overflow-hidden relative flex flex-col"
      >
        <StoryProgressBars ids={stories.map((item) => item.id)} current={player.index} progress={player.progress} />
        <div className="absolute top-7 left-4 right-24 z-30 flex items-center gap-2.5 text-white">
          <img src={story.user.avatar} alt="" className="w-9 h-9 rounded-full object-cover border-2 border-white shrink-0" />
          <div className="text-xs min-w-0">
            <b className="block truncate">{story.user.name}</b>
            <div className="text-white/80">{timeAgo(story.createdAt)}</div>
          </div>
        </div>

        <div className="flex-1 relative">
          {story.type === 'text' ? (
            <div
              className={`w-full h-full p-8 flex items-center justify-center text-center bg-gradient-to-br ${story.backgroundGradient} text-white text-2xl font-extrabold`}
            >
              {story.textContent}
            </div>
          ) : (
            <img src={story.mediaUrl} alt="" className="w-full h-full object-cover" />
          )}
          {/* Vùng bấm vô hình: 1/3 bên trái = lùi, phần còn lại = tiến */}
          <div onClick={player.prev} className="absolute left-0 inset-y-0 w-1/3 z-20" />
          <div onClick={player.next} className="absolute right-0 inset-y-0 w-2/3 z-20" />
        </div>

        <div className="p-4 pb-[max(1rem,env(safe-area-inset-bottom))] bg-gradient-to-t from-black/80 to-transparent space-y-3 text-white relative z-30 max-h-[45%] overflow-y-auto">
          {isMine ? (
            <StoryOwnerPanel story={story} showViewers={showViewers} onToggleViewers={() => setShowViewers(!showViewers)} />
          ) : (
            <StoryReplyPanel story={story} onTypingChange={setTyping} />
          )}
        </div>
      </div>
    </div>
  );
};
