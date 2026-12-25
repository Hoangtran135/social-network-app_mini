import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { BellOff, Minus, MoreHorizontal, X } from 'lucide-react';
import { useSocial } from '../../../context/SocialContext';
import { useAuth } from '../../../context/AuthContext';
import { useConfirm } from '../../../context/ConfirmDialogContext';
import { useClickOutside } from '../../../hooks/useClickOutside';
import { Conversation, User } from '../../../types';
import { NicknameDialog } from '../NicknameDialog';
import { activityText, isPhone, THEME_COLORS } from './chatHelpers';

/** Các công cụ mở từ menu "..." mà cửa sổ chat tự hiện (ô tìm kiếm, kho tệp, thành viên, tuỳ chỉnh nhóm). */
export type ChatTool = 'search' | 'media' | 'members' | 'edit';

interface ChatHeaderProps {
  conversation: Conversation;
  partner?: User; // người kia (chat 1-1); nhóm chat thì không có
  title?: string;
  avatar?: string;
  color: string;
  onClose: () => void;
  onToggleMinimize: () => void;
  onOpenLink: () => void;
  onOpenTool: (tool: ChatTool) => void;
}

const MENU_ITEM = 'w-full text-left px-2 py-1.5 rounded hover:bg-slate-50';

/**
 * Thanh tiêu đề (màu chủ đề): bấm vào để thu nhỏ. Menu "..." có: xem trang cá nhân, tìm trong cuộc trò chuyện,
 * file phương tiện, tắt thông báo, biệt danh, màu chủ đề; nhóm chat có thêm thành viên, tuỳ chỉnh nhóm, rời nhóm;
 * tin nhắn với trang có thêm "Xem trang".
 * Biệt danh và màu chủ đề lưu trên server, mọi thành viên đều thấy giống nhau.
 */
export const ChatHeader: React.FC<ChatHeaderProps> = (props) => {
  const { conversation, partner, title, avatar, color, onClose, onToggleMinimize, onOpenLink, onOpenTool } = props;
  const { setNickname, setChatTheme, setChatMuted, leaveGroupChat } = useSocial();
  const { currentUser } = useAuth();
  const confirm = useConfirm();
  const [menuOpen, setMenuOpen] = useState(false);
  const [nicknameOpen, setNicknameOpen] = useState(false);
  const menuRef = useClickOutside(() => setMenuOpen(false));
  const isMuted = !!currentUser && !!conversation.mutedBy?.includes(currentUser.id);
  const isGroupChat = conversation.isGroup && !conversation.page; // tin nhắn với trang không có thành viên / đổi tên / rời nhóm

  /** Trên điện thoại cửa sổ chiếm cả màn hình nên bấm thanh tiêu đề không thu nhỏ (chỉ có nút đóng). */
  const minimizeUnlessPhone = () => {
    if (!isPhone()) onToggleMinimize();
  };

  /** Bấm một mục trong menu: đóng menu rồi làm việc của mục đó. */
  const choose = (action: () => void) => () => {
    setMenuOpen(false);
    action();
  };

  const leave = async () => {
    const ok = await confirm('Rời nhóm chat? Bạn sẽ không nhận được tin nhắn của nhóm này nữa.');
    if (ok && (await leaveGroupChat(conversation.id))) onClose();
  };

  return (
    <>
      <div
        onClick={minimizeUnlessPhone}
        style={{ backgroundColor: color }}
        className="h-14 px-3 flex items-center gap-2 text-white sm:cursor-pointer sm:rounded-t-2xl shrink-0"
      >
        <img src={avatar} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
        <div className="flex-1 min-w-0">
          <div className="font-semibold text-xs truncate">
            {title}
            {isMuted && <BellOff aria-label="Đã tắt thông báo" className="inline w-3 h-3 ml-1 align-[-2px] opacity-80" />}
          </div>
          {partner && <div className="text-[11px] opacity-80">{activityText(partner)}</div>}
          {conversation.page && <div className="text-[11px] opacity-80">Tin nhắn với trang</div>}
          {conversation.isGroup && !conversation.page && (
            <div className="text-[11px] opacity-80">{conversation.participants.length} thành viên</div>
          )}
        </div>

        {/* stopPropagation: bấm các nút bên phải thì không tính là bấm vào thanh tiêu đề */}
        <div className="flex items-center" onClick={(e) => e.stopPropagation()}>
          <div className="relative" ref={menuRef}>
            <button aria-label="Tuỳ chọn" onClick={() => setMenuOpen(!menuOpen)} className="p-2 rounded-full hover:bg-white/20">
              <MoreHorizontal className="w-4 h-4" />
            </button>
            {menuOpen && (
              <div className="absolute right-0 top-full mt-1 w-56 max-h-[22rem] overflow-y-auto bg-white rounded-xl shadow-2xl border border-slate-200 p-2 z-50 text-slate-700 text-xs font-semibold space-y-0.5">
                {partner && (
                  <Link to={`/profile/${partner.id}`} onClick={onOpenLink} className="block px-2 py-1.5 rounded hover:bg-slate-50">
                    Xem trang cá nhân
                  </Link>
                )}
                <button onClick={choose(() => onOpenTool('search'))} className={MENU_ITEM}>
                  Tìm kiếm trong cuộc trò chuyện
                </button>
                <button onClick={choose(() => onOpenTool('media'))} className={MENU_ITEM}>
                  File phương tiện và tệp
                </button>
                {conversation.page && (
                  <Link to={`/pages/${conversation.page.id}`} onClick={onOpenLink} className="block px-2 py-1.5 rounded hover:bg-slate-50">
                    Xem trang
                  </Link>
                )}
                {isGroupChat && (
                  <>
                    <button onClick={choose(() => onOpenTool('members'))} className={MENU_ITEM}>
                      Thành viên nhóm
                    </button>
                    <button onClick={choose(() => onOpenTool('edit'))} className={MENU_ITEM}>
                      Đổi tên, ảnh nhóm
                    </button>
                  </>
                )}
                <button onClick={choose(() => setChatMuted(conversation.id, !isMuted))} className={MENU_ITEM}>
                  {isMuted ? 'Bật thông báo' : 'Tắt thông báo'}
                </button>
                <button onClick={choose(() => setNicknameOpen(true))} className={MENU_ITEM}>
                  Biệt danh
                </button>
                <p className="px-2 pt-1 text-slate-400">Màu chủ đề</p>
                <div className="grid grid-cols-8 gap-1 px-2 pb-1">
                  {THEME_COLORS.map((themeColor) => (
                    <button
                      key={themeColor}
                      aria-label={`Màu ${themeColor}`}
                      aria-pressed={color === themeColor}
                      onClick={() => setChatTheme(conversation.id, themeColor)}
                      style={{ backgroundColor: themeColor }}
                      className={`w-5 h-5 rounded-full ${color === themeColor ? 'ring-2 ring-slate-800' : ''}`}
                    />
                  ))}
                </div>
                {isGroupChat && !conversation.groupId && (
                  <button onClick={choose(leave)} className={`${MENU_ITEM} text-rose-600`}>
                    Rời nhóm
                  </button>
                )}
              </div>
            )}
          </div>
          <button aria-label="Thu nhỏ" onClick={onToggleMinimize} className="max-sm:hidden p-2 rounded-full hover:bg-white/20">
            <Minus className="w-4 h-4" />
          </button>
          <button aria-label="Đóng cuộc trò chuyện" onClick={onClose} className="p-2 rounded-full hover:bg-white/20">
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {nicknameOpen && currentUser && (
        <NicknameDialog
          conversation={conversation}
          meId={currentUser.id}
          onSave={(userId, nickname) => setNickname(conversation.id, userId, nickname)}
          onClose={() => setNicknameOpen(false)}
        />
      )}
    </>
  );
};
