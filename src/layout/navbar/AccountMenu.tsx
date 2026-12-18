import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bookmark, Clapperboard, Clock, Flag, LogOut, Moon, Settings, ShieldCheck, Sun, User as UserIcon, UsersRound } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useTheme } from '../../context/ThemeContext';
import { DROPDOWN } from '../dropdown';

const MENU_ITEM = 'w-full px-4 py-2.5 text-sm hover:bg-slate-50 flex items-center gap-2.5 font-medium';
const ICON = 'w-4 h-4 text-slate-400';

interface AccountMenuProps {
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
}

/**
 * Nút ảnh đại diện góc phải và menu tài khoản: trang cá nhân, các lối tắt (chỉ trên màn hình nhỏ),
 * quản trị hệ thống (chỉ admin), cài đặt, đổi giao diện sáng / tối, đăng xuất.
 * Bấm bất kỳ mục nào thì menu đóng lại.
 */
export const AccountMenu: React.FC<AccountMenuProps> = ({ open, onToggle, onClose }) => {
  const { currentUser, logout } = useAuth();
  const { resolved, toggle: toggleTheme } = useTheme();
  const navigate = useNavigate();
  const isDark = resolved === 'dark';

  const signOut = () => {
    logout();
    navigate('/login');
  };

  return (
    <div className="sm:relative">
      <button
        onClick={onToggle}
        aria-label="Tài khoản"
        aria-expanded={open}
        className="block size-10 rounded-full ring-2 ring-transparent hover:ring-blue-400 transition-shadow"
      >
        <img src={currentUser?.avatar} alt="" className="size-full rounded-full object-cover" />
      </button>
      {open && (
        <div className={`${DROPDOWN} sm:w-64`} onClick={onClose}>
          <div className="px-4 py-2 border-b border-slate-100 mb-1">
            <div className="font-semibold text-slate-800 text-sm truncate">{currentUser?.name}</div>
            <div className="text-xs text-slate-400 truncate">@{currentUser?.username}</div>
          </div>
          <Link to={`/profile/${currentUser?.id}`} className={`${MENU_ITEM} text-slate-700`}>
            <UserIcon className={ICON} /> Trang cá nhân
          </Link>
          {/* Trên màn hình lớn các mục này đã có ở sidebar trái */}
          <Link to="/groups" className={`${MENU_ITEM} text-slate-700 lg:hidden`}>
            <UsersRound className={ICON} /> Nhóm
          </Link>
          <Link to="/pages" className={`${MENU_ITEM} text-slate-700 lg:hidden`}>
            <Flag className={ICON} /> Trang
          </Link>
          <Link to="/reels" className={`${MENU_ITEM} text-slate-700 lg:hidden`}>
            <Clapperboard className={ICON} /> Reels
          </Link>
          <Link to="/saved" className={`${MENU_ITEM} text-slate-700 lg:hidden`}>
            <Bookmark className={ICON} /> Bài viết đã lưu
          </Link>
          <Link to="/memories" className={`${MENU_ITEM} text-slate-700 lg:hidden`}>
            <Clock className={ICON} /> Kỷ niệm
          </Link>
          {currentUser?.role === 'admin' && (
            <Link to="/admin" className={`${MENU_ITEM} text-blue-600`}>
              <ShieldCheck className="w-4 h-4" /> Quản trị hệ thống
            </Link>
          )}
          <Link to="/settings" className={`${MENU_ITEM} text-slate-700`}>
            <Settings className={ICON} /> Cài đặt tài khoản
          </Link>
          <button onClick={toggleTheme} className={`${MENU_ITEM} text-slate-700`}>
            {isDark ? <Sun className={ICON} /> : <Moon className={ICON} />}
            {isDark ? 'Chế độ sáng' : 'Chế độ tối'}
          </button>
          <button onClick={signOut} className={`${MENU_ITEM} text-rose-600 border-t border-slate-100 mt-1`}>
            <LogOut className="w-4 h-4" /> Đăng xuất
          </button>
        </div>
      )}
    </div>
  );
};
