import React from 'react';
import { Link } from 'react-router-dom';
import { User } from '../../types';

interface UserCardProps {
  user: User;
  note?: string;
  actions: React.ReactNode;
}

/** Thẻ một người: ảnh + tên + @username + dòng phụ (note); actions = các nút bên dưới. */
export const UserCard: React.FC<UserCardProps> = ({ user, note, actions }) => (
  <div className="card p-4 flex flex-col gap-4">
    <Link to={`/profile/${user.id}`} className="flex items-center gap-3 min-w-0">
      <img src={user.avatar} alt="" loading="lazy" className="w-14 h-14 rounded-2xl object-cover shrink-0" />
      <div className="min-w-0 text-xs">
        <b className="text-sm text-slate-900 block truncate">{user.name}</b>
        <span className="text-slate-400 block truncate">@{user.username}</span>
        {note && <p className="text-blue-600 mt-1 truncate">{note}</p>}
      </div>
    </Link>
    <div className="flex gap-2">{actions}</div>
  </div>
);

interface CardGridProps {
  children: React.ReactNode;
}

/** Lưới thẻ: 1 cột trên điện thoại, 2 cột màn hình vừa, 3 cột màn hình lớn. */
export const CardGrid: React.FC<CardGridProps> = ({ children }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">{children}</div>
);
