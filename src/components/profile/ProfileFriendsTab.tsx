import React from 'react';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { User } from '../../types';
import { EmptyState } from '../ui';

interface ProfileFriendsTabProps {
  friends: User[];
}

/** Tab "Bạn bè": lưới thẻ bạn bè, bấm vào để mở trang cá nhân của họ. */
export const ProfileFriendsTab: React.FC<ProfileFriendsTabProps> = ({ friends }) => {
  if (friends.length === 0) return <EmptyState icon={Users} title="Chưa có bạn bè nào" />;
  return (
    <div className="card p-4 sm:p-6 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
      {friends.map((friend) => (
        <Link
          key={friend.id}
          to={`/profile/${friend.id}`}
          className="flex items-center gap-3 p-3 rounded-2xl bg-slate-50 hover:bg-blue-50 min-w-0"
        >
          <img src={friend.avatar} alt="" loading="lazy" className="w-12 h-12 rounded-full object-cover shrink-0" />
          <div className="text-xs min-w-0">
            <b className="text-slate-900 block truncate">{friend.name}</b>
            <div className="text-slate-400 truncate">@{friend.username}</div>
          </div>
        </Link>
      ))}
    </div>
  );
};
