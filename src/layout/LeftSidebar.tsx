import React from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Home, Users, UsersRound, Flag, Clapperboard, Settings, Bell, Bookmark, UserCircle, Clock, Image as ImageIcon, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocial } from '../context/SocialContext';
import { CountBadge } from '../components/ui';

// Sidebar bên trái (màn hình lớn): dòng thông tin của mình và menu lối tắt tới các trang chính, chia 2 nhóm.
// Icon xám trong vòng tròn nhạt cho đỡ rối mắt; chỉ mục đang mở có màu nhấn (vòng xanh, nền trắng).

export const LeftSidebar: React.FC = () => {
  const { currentUser } = useAuth();
  const { notifications, friendRequests } = useSocial();
  const { pathname, search } = useLocation();
  const unread = notifications.filter((n) => !n.isRead).length;
  const myProfile = `/profile/${currentUser?.id}`;

  const groups = [
    [
      { label: 'Bảng tin', path: '/', icon: Home },
      { label: 'Trang cá nhân', path: myProfile, icon: UserCircle },
      { label: 'Bạn bè & Lời mời', path: '/friends', icon: Users, badge: friendRequests.length },
      { label: 'Nhóm', path: '/groups', icon: UsersRound },
      { label: 'Trang', path: '/pages', icon: Flag },
      { label: 'Reels', path: '/reels', icon: Clapperboard },
      { label: 'Thông báo', path: '/notifications', icon: Bell, badge: unread },
    ],
    [
      { label: 'Kỷ niệm', path: '/memories', icon: Clock },
      { label: 'Ảnh của tôi', path: `${myProfile}?tab=photos`, icon: ImageIcon },
      { label: 'Đã lưu', path: '/saved', icon: Bookmark },
      { label: 'Cài đặt tài khoản', path: '/settings', icon: Settings },
      ...(currentUser?.role === 'admin' ? [{ label: 'Quản trị hệ thống', path: '/admin', icon: ShieldCheck }] : []),
    ],
  ];

  // Mục "Ảnh của tôi" có ?tab=photos nên phải so cả query, nếu không nó và "Trang cá nhân" sẽ cùng sáng lên.
  const isActive = (path: string) => {
    const [pathOnly, query] = path.split('?');
    if (pathOnly === '/settings') return pathname.startsWith('/settings');
    if (pathOnly === '/groups' || pathOnly === '/pages') return pathname.startsWith(pathOnly);
    if (pathname !== pathOnly) return false;
    if (query) return search.includes(query);
    if (pathOnly === myProfile) return !search.includes('tab=photos');
    return true;
  };

  return (
    <aside className="hidden lg:block sticky top-20 max-h-[calc(100vh-6rem)] overflow-y-auto" aria-label="Menu chính">
      <Link to={myProfile} className="flex items-center gap-3 px-2 py-2 mb-1 rounded-xl hover:bg-slate-200/70 transition-colors">
        <img src={currentUser?.avatar} alt="" className="size-10 rounded-full object-cover shrink-0 bg-white" />
        <div className="min-w-0">
          <h4 className="text-[15px] font-semibold text-slate-900 truncate">{currentUser?.name}</h4>
          <p className="text-xs text-slate-500 truncate">@{currentUser?.username}</p>
        </div>
      </Link>

      {groups.map((items, i) => (
        <div key={i} className={`space-y-0.5 ${i > 0 ? 'mt-2 pt-2 border-t border-slate-200' : ''}`}>
          {items.map(({ label, path, icon: Icon, badge }) => {
            const active = isActive(path);
            return (
              <Link
                key={path}
                to={path}
                aria-current={active ? 'page' : undefined}
                className={`flex items-center gap-3 px-2 py-1.5 rounded-xl text-[15px] transition-colors ${active ? 'bg-white shadow-sm font-semibold text-blue-600' : 'font-medium text-slate-700 hover:bg-slate-200/70'}`}
              >
                <span className={`size-9 rounded-full flex items-center justify-center shrink-0 ${active ? 'bg-blue-600 text-white' : 'bg-slate-200/80 text-slate-700'}`}>
                  <Icon className="w-[18px] h-[18px]" />
                </span>
                <span className="flex-1 truncate">{label}</span>
                {!!badge && <CountBadge count={badge} />}
              </Link>
            );
          })}
        </div>
      ))}
    </aside>
  );
};
