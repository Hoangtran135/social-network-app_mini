import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, RotateCcw, SmilePlus, Trash2, Video as VideoIcon } from 'lucide-react';
import { useSocial } from '../../../context/SocialContext';
import { useAuth } from '../../../context/AuthContext';
import { Message } from '../../../types';
import { timeAgo } from '../../../utils/format';
import { bubbleClass, REACTION_EMOJIS } from './chatHelpers';

interface MessageBubbleProps {
  message: Message;
  conversationId: string;
  color: string;
  status?: string; // "Đã gửi / Đã nhận / Đã xem" (chỉ tin cuối cùng của mình)
  onOpenLink: () => void;
}

const SMALL_BUTTON = 'p-1 rounded-full bg-white border border-slate-200 text-slate-500';

interface MessageContentProps {
  message: Message;
  isMine: boolean;
  onOpenLink: () => void;
}

/** Nội dung bên trong bong bóng: chữ, bài viết được chia sẻ, ảnh / video, giờ gửi. */
const MessageContent: React.FC<MessageContentProps> = ({ message, isMine, onOpenLink }) => (
  <>
    {message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>}
    {message.sharedPostId && (
      <Link to={`/post/${message.sharedPostId}`} onClick={onOpenLink} className="block underline">
        📄 Xem bài viết được chia sẻ
      </Link>
    )}
    {message.attachments?.map((attachment) =>
      attachment.type === 'image' ? (
        <img key={attachment.url} src={attachment.url} alt="" className="mt-1.5 rounded-lg max-h-40 w-full object-cover" />
      ) : (
        <a key={attachment.url} href={attachment.url} target="_blank" rel="noreferrer" className="mt-1.5 flex items-center gap-1.5 underline">
          <VideoIcon className="w-4 h-4 shrink-0" /> <span className="min-w-0 break-words">{attachment.name}</span>
        </a>
      )
    )}
    <div className="text-[11px] mt-1 flex items-center justify-end gap-1 opacity-70">
      {timeAgo(message.createdAt)} {isMine && message.isRead && <CheckCheck className="w-3 h-3" />}
    </div>
  </>
);

/** Một tin nhắn: tin của mình bên phải (màu chủ đề), của người khác bên trái. Rê chuột để thả cảm xúc / thu hồi / xoá. */
export const MessageBubble: React.FC<MessageBubbleProps> = ({ message, conversationId, color, status, onOpenLink }) => {
  const { recallMessage, reactToMessage, deleteMessageForMe } = useSocial();
  const { currentUser } = useAuth();
  const [showReactions, setShowReactions] = useState(false);

  // Tin hệ thống (vd "A đã đặt biệt danh...") hiện ở giữa
  if (message.kind === 'system') return <p className="text-center text-[11px] text-slate-400">{message.content}</p>;

  const isMine = message.senderId === currentUser?.id;
  const isRecalled = !!message.isRecalled;
  const reactions = Object.values(message.reactions || {});
  const react = (emoji: string) => {
    reactToMessage(conversationId, message.id, emoji);
    setShowReactions(false);
  };

  return (
    <div className={`group flex items-end gap-1.5 ${isMine ? 'flex-row-reverse' : ''}`}>
      {!isMine && <img src={message.senderAvatar} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />}

      <div className="max-w-[75%] min-w-0">
        <div
          style={isMine && !isRecalled ? { backgroundColor: color } : undefined}
          className={`rounded-2xl px-3 py-2 text-xs ${bubbleClass(isRecalled, isMine)}`}
        >
          {isRecalled ? 'Tin nhắn đã được thu hồi' : <MessageContent message={message} isMine={isMine} onOpenLink={onOpenLink} />}
        </div>
        {reactions.length > 0 && (
          <div className={`mt-1 text-[11px] ${isMine ? 'text-right' : ''}`}>
            {[...new Set(reactions)].join('')} {reactions.length > 1 && reactions.length}
          </div>
        )}
        {isMine && status && <div className="mt-0.5 text-[11px] text-slate-400 text-right">{status}</div>}
      </div>

      {/* Các nút nhỏ hiện khi rê chuột (luôn hiện trên màn hình cảm ứng) */}
      <div className="relative flex gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100">
        {!isRecalled && (
          <button aria-label="Thả cảm xúc" onClick={() => setShowReactions(!showReactions)} className={SMALL_BUTTON}>
            <SmilePlus className="w-3 h-3" />
          </button>
        )}
        {isMine && !isRecalled && (
          <button title="Thu hồi" onClick={() => recallMessage(conversationId, message.id)} className={`${SMALL_BUTTON} hover:text-rose-600`}>
            <RotateCcw className="w-3 h-3" />
          </button>
        )}
        <button title="Xoá với tôi" onClick={() => deleteMessageForMe(conversationId, message.id)} className={`${SMALL_BUTTON} hover:text-rose-600`}>
          <Trash2 className="w-3 h-3" />
        </button>
        {showReactions && !isRecalled && (
          <div className={`absolute bottom-full mb-1 flex bg-white border border-slate-200 rounded-full shadow-lg p-1 z-20 ${isMine ? 'right-0' : 'left-0'}`}>
            {REACTION_EMOJIS.map((emoji) => (
              <button key={emoji} onClick={() => react(emoji)} className="p-0.5 text-sm hover:scale-125 transition-transform">
                {emoji}
              </button>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
