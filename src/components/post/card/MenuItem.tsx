import React from 'react';
import { LucideIcon } from 'lucide-react';

interface MenuItemProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  danger?: boolean;
}

/** Một dòng trong menu thả xuống của bài viết. danger = chữ đỏ (dùng cho các nút xoá). */
export const MenuItem: React.FC<MenuItemProps> = ({
  icon: Icon,
  label,
  onClick,
  danger = false,
}) => {
  const color = danger ? 'text-rose-600' : 'text-slate-700';
  return (
    <button
      onClick={onClick}
      className={`w-full px-3.5 py-2.5 text-left flex items-center gap-2.5 hover:bg-slate-50 whitespace-nowrap ${color}`}
    >
      <Icon className="w-4 h-4" /> {label}
    </button>
  );
};
