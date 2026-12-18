import React from 'react';
import { Link } from 'react-router-dom';
import { Cake } from 'lucide-react';
import { User } from '../../types';
import { todayMonthDay } from '../../utils/profileInfo';
import { Avatar } from '../ui';

// Thẻ "Sinh nhật hôm nay" ở cột phải: bạn bè có sinh nhật hôm nay + nút "Chúc mừng" (mở cửa sổ chat với người đó).
// Không có ai sinh nhật hôm nay thì không hiện gì.

interface TodayBirthdaysProps {
  friends: User[];
  onWish: (friend: User) => void;
}

export const TodayBirthdays: React.FC<TodayBirthdaysProps> = ({ friends, onWish }) => {
  const today = todayMonthDay();
  const birthdayFriends = friends.filter((friend) => friend.birthday === today);
  if (birthdayFriends.length === 0) return null;

  return (
    <div className="card p-4" aria-label="Sinh nhật hôm nay">
      <h4 className="section-title flex items-center gap-2 mb-3">
        <Cake className="w-4 h-4 text-pink-500" /> Sinh nhật hôm nay
      </h4>
      <ul className="space-y-2">
        {birthdayFriends.map((friend) => (
          <li key={friend.id} className="flex items-center gap-2.5">
            <Avatar src={friend.avatar} size="w-8 h-8" />
            <Link to={`/profile/${friend.id}`} className="min-w-0 flex-1 text-xs font-semibold text-slate-800 truncate hover:underline">
              {friend.name}
            </Link>
            <button onClick={() => onWish(friend)} className="btn-secondary btn-sm shrink-0">
              Chúc mừng
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
};
