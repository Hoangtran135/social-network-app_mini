import React, { useEffect, useRef, useState } from 'react';
import { MessageCircle, Pin, X } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { useAuth } from '../../context/AuthContext';
import { ChatHeader, ChatTool } from './window/ChatHeader';
import { ChatMediaDialog, ChatSearchPanel, GroupEditDialog, GroupMembersDialog } from './window/ChatToolDialogs';
import { MessageBubble } from './window/MessageBubble';
import { MessageInput } from './window/MessageInput';
import { useMessageDraft } from './window/useMessageDraft';
import { deliveryStatus, isPhone, quoteText, scrollToMessage, THEME_COLORS } from './window/chatHelpers';

// Một cửa sổ chat nổi ở góc dưới màn hình (thu nhỏ được; trên điện thoại thì chiếm cả màn hình). Gồm:
//   ChatHeader      — thanh tiêu đề màu chủ đề, menu "..." (trang cá nhân, tìm kiếm, kho tệp, tắt thông báo, biệt danh,
//                     màu chủ đề; nhóm chat: thành viên, đổi tên / ảnh, rời nhóm)
//   thanh tin ghim  — bấm vào để nhảy tới tin đang ghim
//   MessageBubble   — từng tin nhắn (thả cảm xúc, trả lời, ghim, sửa, thu hồi, xoá với tôi)
//   MessageInput    — ô nhập, đính kèm ảnh / video, emoji, ghi âm
//   ChatToolDialogs — các công cụ mở từ menu "..."
// Nội dung đang soạn nằm trong useMessageDraft, ở ngay component này, để thu nhỏ cửa sổ rồi mở lại không bị mất.

interface ChatWindowProps {
  conversationId: string;
  minimized: boolean;
  right: number; // khoảng cách tới mép phải màn hình (các cửa sổ xếp cạnh nhau)
  onClose: () => void;
  onToggleMinimize: () => void;
}

export const ChatWindow: React.FC<ChatWindowProps> = ({ conversationId, minimized, right, onClose, onToggleMinimize }) => {
  const { conversations, messages, loadMessages, markConversationRead, typingIn } = useSocial();
  const { currentUser } = useAuth();
  const draft = useMessageDraft(conversationId);
  const endRef = useRef<HTMLDivElement>(null);
  const list = messages[conversationId];
  const conversation = conversations.find((item) => item.id === conversationId);
  const [tool, setTool] = useState<ChatTool | null>(null);
  const [highlightId, setHighlightId] = useState<string | null>(null);

  // Tin vừa nhảy tới được tô sáng 2 giây
  useEffect(() => {
    if (!highlightId) return;
    const timer = setTimeout(() => setHighlightId(null), 2000);
    return () => clearTimeout(timer);
  }, [highlightId]);

  // Mở cửa sổ → tải tin nhắn (server đánh dấu đã đọc)
  useEffect(() => {
    loadMessages(conversationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi hội thoại; hàm lấy từ useSocial() được tạo mới mỗi lần render, đưa vào sẽ tải lại liên tục
  }, [conversationId]);

  // Cửa sổ đang mở mà có tin mới tới → coi như đã đọc
  const hasUnread = !!list && !!conversation?.unreadCount;
  useEffect(() => {
    if (hasUnread && !minimized) markConversationRead(conversationId);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hàm lấy từ useSocial() được tạo mới mỗi lần render
  }, [hasUnread, minimized, conversationId]);

  // Có tin mới hoặc vừa mở rộng cửa sổ → cuộn xuống cuối (thả cảm xúc vào tin cũ thì đứng yên)
  const lastMessageId = list?.at(-1)?.id;
  useEffect(() => {
    if (!minimized) endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [lastMessageId, minimized]);

  if (!conversation || !currentUser) return null;

  // Chat 1-1: hiện tên (ưu tiên biệt danh) và ảnh của người kia; nhóm chat: tên và ảnh của nhóm
  const partner = conversation.isGroup ? undefined : conversation.participants.find((person) => person.id !== currentUser.id);
  const title = partner ? conversation.nicknames?.[partner.id] || partner.name : conversation.name;
  const avatar = partner ? partner.avatar : conversation.avatar;
  const color = conversation.themeColor || THEME_COLORS[0];

  /** Bấm liên kết trong chat (trang cá nhân, bài viết): trên điện thoại phải đóng chat thì mới thấy trang vừa mở. */
  const closeOnPhone = () => {
    if (isPhone()) onClose();
  };

  if (minimized) {
    return (
      <div
        onClick={onToggleMinimize}
        style={{ right }}
        className="max-sm:hidden fixed bottom-0 w-[280px] h-12 px-3 bg-white rounded-t-xl shadow-2xl border border-slate-200 z-40 cursor-pointer flex items-center gap-2"
      >
        <img src={avatar} alt="" className="w-8 h-8 rounded-full object-cover" />
        <span className="flex-1 font-semibold text-xs text-slate-800 truncate">{title}</span>
        <button
          aria-label="Đóng cuộc trò chuyện"
          onClick={(e) => {
            e.stopPropagation(); // không để cú bấm "đóng" lan ra cả thanh (sẽ vừa đóng vừa mở rộng)
            onClose();
          }}
          className="p-1 rounded-full text-slate-400 hover:bg-slate-100"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    );
  }

  // "A, B đang gõ..."
  const typingIds = typingIn[conversationId] || [];
  const typingNames = typingIds
    .map((id) => conversation.participants.find((person) => person.id === id)?.name)
    .filter((name): name is string => !!name);
  // Tin cuối cùng của mình hiện trạng thái "Đã gửi / Đã nhận / Đã xem"
  const myMessages = (list || []).filter((m) => m.senderId === currentUser.id && m.kind !== 'system' && !m.isRecalled);
  const lastMine = myMessages.at(-1);
  const pinned = conversation.pinnedMessage;

  /** Nhảy tới một tin (từ kết quả tìm kiếm / thanh tin ghim) và tô sáng nó. */
  const jumpTo = (messageId: string) => {
    setTool(null);
    setHighlightId(messageId);
    scrollToMessage(messageId);
  };

  return (
    <div
      style={{ right }}
      className="max-sm:right-0! max-sm:inset-0 max-sm:w-full max-sm:h-[100dvh] max-sm:rounded-none fixed bottom-0 w-[330px] h-[440px] bg-white rounded-t-2xl shadow-2xl border border-slate-200 z-40 flex flex-col"
    >
      <ChatHeader
        conversation={conversation}
        partner={partner}
        title={title}
        avatar={avatar}
        color={color}
        onClose={onClose}
        onToggleMinimize={onToggleMinimize}
        onOpenLink={closeOnPhone}
        onOpenTool={setTool}
      />

      {pinned && (
        <button
          onClick={() => jumpTo(pinned.id)}
          aria-label="Tin nhắn đang ghim"
          className="px-3 py-1.5 flex items-center gap-2 border-b border-slate-200 bg-white text-left text-[11px] hover:bg-slate-50 shrink-0"
        >
          <Pin className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          <span className="flex-1 min-w-0">
            <span className="block font-semibold text-slate-700">Tin nhắn đã ghim</span>
            <span className="block truncate text-slate-500">
              {pinned.senderName}: {quoteText(pinned)}
            </span>
          </span>
        </button>
      )}

      <div className="relative flex-1 min-h-0 flex flex-col">
        {tool === 'search' && <ChatSearchPanel conversationId={conversationId} onJump={jumpTo} onClose={() => setTool(null)} />}
        <div className="flex-1 p-3 overflow-y-auto overscroll-contain space-y-3 bg-slate-50">
          {list?.length === 0 && (
            <p className="h-full flex flex-col items-center justify-center text-xs text-slate-400">
              <MessageCircle className="w-8 h-8 mb-2" /> Hãy gửi lời chào để bắt đầu trò chuyện!
            </p>
          )}
          {list?.map((message) => (
            <MessageBubble
              key={message.id}
              message={message}
              conversationId={conversationId}
              color={color}
              status={message.id === lastMine?.id ? deliveryStatus(message) : undefined}
              isPinned={message.id === pinned?.id}
              highlighted={message.id === highlightId}
              onReply={draft.startReply}
              onEdit={draft.startEdit}
              onOpenLink={closeOnPhone}
            />
          ))}
          <div ref={endRef} />
        </div>
      </div>

      {typingNames.length > 0 && (
        <div role="status" className="px-3 py-1 text-[11px] text-slate-500 bg-slate-50 flex items-center gap-1.5">
          <span aria-hidden="true" className="animate-pulse tracking-widest">
            •••
          </span>{' '}
          {typingNames.join(', ')} đang gõ...
        </div>
      )}

      <MessageInput draft={draft} color={color} />

      {tool === 'media' && <ChatMediaDialog conversationId={conversationId} onClose={() => setTool(null)} />}
      {tool === 'members' && <GroupMembersDialog conversation={conversation} meId={currentUser.id} onClose={() => setTool(null)} />}
      {tool === 'edit' && <GroupEditDialog conversation={conversation} onClose={() => setTool(null)} />}
    </div>
  );
};
