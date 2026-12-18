import React, { useState } from 'react';
import { Send } from 'lucide-react';
import { useSocial } from '../../../context/SocialContext';
import { useAuth } from '../../../context/AuthContext';
import { Story } from '../../../types';

const STORY_EMOJIS = ['❤️', '🔥', '👏', '😮', '😂'];

interface StoryReplyPanelProps {
  story: Story;
  onTypingChange: (typing: boolean) => void;
}

/**
 * Phần dưới story CỦA NGƯỜI KHÁC: thả cảm xúc, hoặc gõ trả lời (gửi thành tin nhắn cho người đăng).
 * onTypingChange(true) khi đang gõ để trình xem tạm dừng, không tự chuyển story.
 */
export const StoryReplyPanel: React.FC<StoryReplyPanelProps> = ({ story, onTypingChange }) => {
  const { reactToStory, sendMessage, getOrCreateConversation, showToast } = useSocial();
  const { currentUser } = useAuth();
  const [reply, setReply] = useState('');
  const myEmoji = story.reactions?.find((reaction) => reaction.userId === currentUser?.id)?.emoji;

  const react = async (emoji: string) => {
    if (await reactToStory(story.id, emoji)) showToast(`Đã gửi cảm xúc ${emoji} tới ${story.user.name}`);
  };

  const sendReply = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = reply.trim();
    if (!text) return;
    setReply('');
    const conversationId = await getOrCreateConversation(story.user);
    const sent = conversationId && (await sendMessage(conversationId, `Trả lời Story: "${text}"`));
    if (sent) {
      showToast(`Đã gửi tới ${story.user.name}`);
      return;
    }
    setReply((current) => current || text); // lỗi (đã có toast báo) → trả lại nội dung để gửi lại
  };

  return (
    <>
      <div className="flex justify-around text-2xl">
        {STORY_EMOJIS.map((emoji) => (
          <button
            key={emoji}
            aria-label={`Phản hồi ${emoji}`}
            aria-pressed={myEmoji === emoji}
            onClick={() => react(emoji)}
            className={`p-1 rounded-full hover:scale-125 transition-transform ${myEmoji === emoji ? 'bg-white/30 scale-110' : ''}`}
          >
            {emoji}
          </button>
        ))}
      </div>
      <form onSubmit={sendReply} className="flex gap-2">
        <input
          value={reply}
          onChange={(e) => setReply(e.target.value)}
          onFocus={() => onTypingChange(true)}
          onBlur={() => onTypingChange(false)}
          placeholder={`Gửi tin nhắn cho ${story.user.name}...`}
          className="flex-1 text-xs px-3.5 py-2 bg-white/20 rounded-full placeholder-white/60 focus:outline-none"
        />
        <button type="submit" aria-label="Gửi" disabled={!reply.trim()} className="p-2.5 bg-indigo-600 rounded-full disabled:opacity-50">
          <Send className="w-3.5 h-3.5" />
        </button>
      </form>
    </>
  );
};
