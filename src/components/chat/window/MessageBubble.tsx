import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCheck, CornerUpLeft, Pencil, Pin, RotateCcw, SmilePlus, Trash2, Video as VideoIcon } from 'lucide-react';
import { useSocial } from '../../../context/SocialContext';
import { useAuth } from '../../../context/AuthContext';
import { Message, MessageAttachment } from '../../../types';
import { timeAgo } from '../../../utils/format';
import { bubbleClass, quoteText, REACTION_EMOJIS, scrollToMessage } from './chatHelpers';

interface MessageBubbleProps {
  message: Message;
  conversationId: string;
  color: string;
  status?: string; // "Đã gửi / Đã nhận / Đã xem" (chỉ tin cuối cùng của mình)
  isPinned?: boolean; // tin này đang được ghim
  highlighted?: boolean; // vừa nhảy tới từ kết quả tìm kiếm / tin ghim
  onReply: (message: Message) => void;
  onEdit: (message: Message) => void;
  onOpenLink: () => void;
}

const SMALL_BUTTON = 'p-1 rounded-full bg-white border border-slate-200 text-slate-500';

interface AttachmentViewProps {
  attachment: MessageAttachment;
}

/** Một tệp đính kèm: ảnh hiện luôn, ghi âm có nút phát, tệp khác (video...) là đường dẫn mở tab mới. */
const AttachmentView: React.FC<AttachmentViewProps> = ({ attachment }) => {
  if (attachment.type === 'image') return <img src={attachment.url} alt="" className="mt-1.5 rounded-lg max-h-40 w-full object-cover" />;
  if (attachment.type === 'audio') {
    return <audio controls preload="none" src={attachment.url} aria-label="Tin nhắn thoại" className="mt-1.5 h-9 w-56 max-w-full" />;
  }
  return (
    <a href={attachment.url} target="_blank" rel="noreferrer" className="mt-1.5 flex items-center gap-1.5 underline">
      <VideoIcon className="w-4 h-4 shrink-0" /> <span className="min-w-0 break-words">{attachment.name}</span>
    </a>
  );
};

interface MessageContentProps {
  message: Message;
  isMine: boolean;
  onOpenLink: () => void;
}

/** Nội dung bên trong bong bóng: chữ, bài viết được chia sẻ, ảnh / video / ghi âm, giờ gửi, nhãn "Đã chỉnh sửa". */
const MessageContent: React.FC<MessageContentProps> = ({ message, isMine, onOpenLink }) => (
  <>
    {message.content && <p className="whitespace-pre-wrap break-words">{message.content}</p>}
    {message.sharedPostId && (
      <Link to={`/post/${message.sharedPostId}`} onClick={onOpenLink} className="block underline">
        📄 Xem bài viết được chia sẻ
      </Link>
    )}
    {message.attachments?.map((attachment) => <AttachmentView key={attachment.url} attachment={attachment} />)}
    <div className="text-[11px] mt-1 flex items-center justify-end gap-1 opacity-70">
      {message.editedAt && <span>Đã chỉnh sửa ·</span>}
      {timeAgo(message.createdAt)} {isMine && message.isRead && <CheckCheck className="w-3 h-3" />}
    </div>
  </>
);

interface ReplyQuoteProps {
  message: Message;
  isMine: boolean;
}

/** Trích dẫn tin đang được trả lời, nằm ngay trên bong bóng; bấm vào thì cuộn tới tin gốc. */
const ReplyQuote: React.FC<ReplyQuoteProps> = ({ message, isMine }) => {
  const quote = message.replyTo;
  if (!quote) return null;
  return (
    <button
      type="button"
      onClick={() => scrollToMessage(quote.id)}
      className={`mb-0.5 max-w-full block rounded-2xl bg-slate-200/80 px-3 py-1.5 text-left text-[11px] text-slate-600 ${isMine ? 'ml-auto' : ''}`}
    >
      <span className="flex items-center gap-1 font-semibold text-slate-500">
        <CornerUpLeft className="w-3 h-3" /> Trả lời {quote.senderName}
      </span>
      <span className="block truncate">{quoteText(quote)}</span>
    </button>
  );
};

/**
 * Một tin nhắn: tin của mình bên phải (màu chủ đề), của người khác bên trái.
 * Rê chuột để thả cảm xúc / trả lời / ghim / sửa (tin của mình) / thu hồi / xoá với tôi.
 */
export const MessageBubble: React.FC<MessageBubbleProps> = (props) => {
  const { message, conversationId, color, status, isPinned = false, highlighted = false, onReply, onEdit, onOpenLink } = props;
  const { recallMessage, reactToMessage, deleteMessageForMe, togglePinMessage } = useSocial();
  const { currentUser } = useAuth();
  const [showReactions, setShowReactions] = useState(false);

  // Tin hệ thống (vd "A đã đặt biệt danh...") hiện ở giữa
  if (message.kind === 'system') return <p className="text-center text-[11px] text-slate-400">{message.content}</p>;

  const isMine = message.senderId === currentUser?.id;
  const isRecalled = !!message.isRecalled;
  const canEdit = isMine && !isRecalled && !!message.content && !message.sharedPostId;
  const reactions = Object.values(message.reactions || {});
  const react = (emoji: string) => {
    reactToMessage(conversationId, message.id, emoji);
    setShowReactions(false);
  };

  return (
    <div
      id={`message-${message.id}`}
      className={`group flex items-end gap-1.5 rounded-xl transition-colors ${isMine ? 'flex-row-reverse' : ''} ${highlighted ? 'bg-amber-100' : ''}`}
    >
      {!isMine && <img src={message.senderAvatar} alt="" className="w-6 h-6 rounded-full object-cover shrink-0" />}

      <div className="max-w-[75%] min-w-0">
        {isPinned && (
          <p className={`mb-0.5 flex items-center gap-1 text-[10px] font-semibold text-amber-600 ${isMine ? 'justify-end' : ''}`}>
            <Pin className="w-3 h-3" /> Đã ghim
          </p>
        )}
        {!isRecalled && <ReplyQuote message={message} isMine={isMine} />}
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
      <div className="relative flex flex-wrap gap-0.5 opacity-0 group-hover:opacity-100 group-focus-within:opacity-100 pointer-coarse:opacity-100">
        {!isRecalled && (
          <>
            <button aria-label="Thả cảm xúc" onClick={() => setShowReactions(!showReactions)} className={SMALL_BUTTON}>
              <SmilePlus className="w-3 h-3" />
            </button>
            <button aria-label="Trả lời tin nhắn" title="Trả lời" onClick={() => onReply(message)} className={`${SMALL_BUTTON} hover:text-blue-600`}>
              <CornerUpLeft className="w-3 h-3" />
            </button>
            <button
              aria-label={isPinned ? 'Bỏ ghim tin nhắn' : 'Ghim tin nhắn'}
              title={isPinned ? 'Bỏ ghim' : 'Ghim'}
              onClick={() => togglePinMessage(conversationId, message.id)}
              className={`${SMALL_BUTTON} hover:text-amber-600`}
            >
              <Pin className="w-3 h-3" />
            </button>
          </>
        )}
        {canEdit && (
          <button aria-label="Sửa tin nhắn" title="Sửa" onClick={() => onEdit(message)} className={`${SMALL_BUTTON} hover:text-blue-600`}>
            <Pencil className="w-3 h-3" />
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
