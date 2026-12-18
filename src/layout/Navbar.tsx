import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Bell, Clapperboard, Home, MessageCircle, Plus, Sparkles, Users, UsersRound } from 'lucide-react';
import { useSocial } from '../context/SocialContext';
import { useClickOutside } from '../hooks/useClickOutside';
import { useEscapeKey } from '../hooks/useEscapeKey';
import { ChatListDropdown } from '../components/chat/ChatListDropdown';
import { SearchBox } from './SearchBox';
import { BadgeButton, NavIconLink } from './navbar/NavButtons';
import { NotificationsDropdown } from './navbar/NotificationsDropdown';
import { AccountMenu } from './navbar/AccountMenu';

// Thanh điều hướng trên cùng: logo + ô tìm kiếm (trái), các tab Trang chủ / Reels / Bạn bè / Nhóm (giữa),
// nút Đăng bài và 3 menu thả xuống: tin nhắn, thông báo, tài khoản (phải). Các phần con nằm trong thư mục navbar/.
// Trên điện thoại: Trang chủ / Bạn bè / Thông báo chuyển xuống thanh điều hướng dưới (MobileNav), menu thả xuống mở rộng hết bề ngang.

type Menu = 'messages' | 'notifications' | 'account';

interface NavbarProps {
  onOpenCreatePost: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({ onOpenCreatePost }) => {
  const { notifications, conversations, friendRequests } = useSocial();
  const { pathname } = useLocation();

  // Chỉ mở một menu tại một thời điểm; bấm ra ngoài hoặc nhấn Esc thì đóng
  const [openMenu, setOpenMenu] = useState<Menu | null>(null);
  const toggle = (menu: Menu) => setOpenMenu(openMenu === menu ? null : menu);
  const closeMenu = () => setOpenMenu(null);
  const menusRef = useClickOutside(closeMenu);
  useEscapeKey(closeMenu);

  const unreadNotifications = notifications.filter((notification) => !notification.isRead).length;
  let unreadMessages = 0; // tổng số tin chưa đọc của mọi cuộc trò chuyện
  for (const conversation of conversations) unreadMessages += conversation.unreadCount;

  return (
    <header className="sticky top-0 z-40 bg-white border-b border-slate-200/70 shadow-[0_1px_8px_-4px_rgb(15_23_42/0.08)]">
      {/* Lưới 3 cột (trái | giữa | phải): cụm tab luôn nằm đúng giữa; trên điện thoại chỉ còn trái + phải */}
      <div className="app-container nav-container h-16 flex sm:grid sm:grid-cols-[1fr_auto_1fr] items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <Link to="/" className="flex items-center gap-2 shrink-0" aria-label="SocialNet - Trang chủ">
            <div className="size-10 rounded-xl bg-gradient-to-tr from-blue-600 to-violet-600 flex items-center justify-center text-white">
              <Sparkles className="w-5 h-5" />
            </div>
            <span className="hidden lg:block text-xl font-semibold tracking-tight bg-gradient-to-r from-blue-600 to-indigo-600 bg-clip-text text-transparent">
              SocialNet
            </span>
          </Link>
          <SearchBox />
        </div>

        <nav aria-label="Điều hướng" className="hidden sm:flex items-center gap-1.5">
          <NavIconLink to="/" title="Trang chủ" icon={Home} active={pathname === '/'} />
          {/* Màn dưới 1280px chỉ giữ 2 tab để còn chỗ cho ô tìm kiếm (Reels, Nhóm vẫn có ở menu trái / thanh dưới) */}
          <NavIconLink to="/reels" title="Reels" icon={Clapperboard} active={pathname.startsWith('/reels')} className="hidden xl:flex" />
          <NavIconLink to="/friends" title="Bạn bè" icon={Users} active={pathname.startsWith('/friends')} badge={friendRequests.length} />
          <NavIconLink to="/groups" title="Nhóm" icon={UsersRound} active={pathname.startsWith('/groups')} className="hidden xl:flex" />
        </nav>

        <div ref={menusRef} className="flex items-center justify-end gap-2">
          <button onClick={onOpenCreatePost} className="hidden lg:inline-flex btn-primary rounded-full pl-3.5 pr-4">
            <Plus className="w-4 h-4" /> Đăng bài
          </button>

          <div className="sm:relative">
            <BadgeButton
              icon={MessageCircle}
              label="Tin nhắn"
              count={unreadMessages}
              active={openMenu === 'messages'}
              onClick={() => toggle('messages')}
            />
            {openMenu === 'messages' && <ChatListDropdown onClose={closeMenu} />}
          </div>

          {/* Trên điện thoại, Thông báo nằm ở thanh điều hướng dưới nên ẩn nút này */}
          <div className="hidden sm:block relative">
            <BadgeButton
              icon={Bell}
              label="Thông báo"
              count={unreadNotifications}
              active={openMenu === 'notifications'}
              onClick={() => toggle('notifications')}
            />
            {openMenu === 'notifications' && <NotificationsDropdown onClose={closeMenu} />}
          </div>

          <AccountMenu open={openMenu === 'account'} onToggle={() => toggle('account')} onClose={closeMenu} />
        </div>
      </div>
    </header>
  );
};
