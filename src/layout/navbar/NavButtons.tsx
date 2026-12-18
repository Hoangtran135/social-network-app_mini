import React from 'react';
import { Link } from 'react-router-dom';
import { LucideIcon } from 'lucide-react';
import { CountBadge } from '../../components/ui';

// Ô tab: rộng dần theo màn hình. Gạch xanh dưới tab đang mở vẽ bằng ::after (các lớp after:...), nằm sát mép dưới thanh điều hướng.
const NAV_TAB =
  'relative items-center justify-center h-10 w-14 lg:w-16 xl:w-20 2xl:w-28 rounded-xl transition-colors after:absolute after:inset-x-0 after:-bottom-3 after:h-[3px] after:rounded-full';
const NAV_TAB_ACTIVE = 'text-blue-600 after:bg-blue-600';
const NAV_TAB_IDLE = 'text-slate-500 hover:bg-slate-100 after:bg-transparent';

interface NavIconLinkProps {
  to: string;
  title: string;
  icon: LucideIcon;
  active: boolean;
  badge?: number;
  className?: string;
}

/** Một tab ở giữa thanh điều hướng (Trang chủ, Bạn bè...): icon + huy hiệu đếm số; đang mở thì có gạch xanh bên dưới. */
export const NavIconLink: React.FC<NavIconLinkProps> = ({ to, title, icon: Icon, active, badge = 0, className = 'flex' }) => (
  <Link
    to={to}
    title={title}
    aria-label={title}
    aria-current={active ? 'page' : undefined}
    className={`${className} ${NAV_TAB} ${active ? NAV_TAB_ACTIVE : NAV_TAB_IDLE}`}
  >
    {/* Huy hiệu bám theo icon (không bám mép tab) để tab rộng ra trên màn lớn vẫn nằm sát icon */}
    <span className="relative">
      <Icon className="w-6 h-6" />
      <CountBadge count={badge} className="absolute -top-2.5 -right-3.5 ring-2 ring-white" />
    </span>
  </Link>
);

interface BadgeButtonProps {
  icon: LucideIcon;
  label: string;
  count: number;
  active?: boolean;
  onClick: () => void;
}

/** Nút tròn có icon và huy hiệu đỏ đếm số chưa đọc (mở menu tin nhắn / thông báo). */
export const BadgeButton: React.FC<BadgeButtonProps> = ({ icon: Icon, label, count, active, onClick }) => (
  <button onClick={onClick} aria-label={label} aria-expanded={active} className={`icon-btn ${active ? 'icon-btn--active' : ''}`}>
    <Icon className="w-5 h-5" />
    <CountBadge count={count} className="absolute -top-1 -right-1 ring-2 ring-white" />
  </button>
);
