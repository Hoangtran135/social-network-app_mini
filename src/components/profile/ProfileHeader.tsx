import React from 'react';
import { Link } from 'react-router-dom';
import { Edit3, FileText, Image as ImageIcon, Info, Users } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { User } from '../../types';
import { SOCIAL_PLATFORMS } from '../../utils/socialLinks';
import { AvatarFrame, TabButton } from '../ui';
import { ProfileActions } from './ProfileActions';
import { ProfileTab } from './profileTabs';
import { FollowStats } from './useProfileData';

interface ProfileHeaderProps {
  user: User;
  isMe: boolean;
  friendsCount: number;
  postsCount: number;
  stats: FollowStats | null;
  onFollowersChange: (count: number) => void;
  tab: ProfileTab;
  onChangeTab: (tab: ProfileTab) => void;
}

interface SocialLinksProps {
  user: User;
}

/** Các nút tròn dẫn tới mạng xã hội khác (Facebook, GitHub...) mà người dùng đã điền. */
const SocialLinks: React.FC<SocialLinksProps> = ({ user }) => {
  const links = SOCIAL_PLATFORMS.filter((platform) => user.socialLinks?.[platform.key]);
  if (links.length === 0) return null;
  return (
    <ul aria-label="Mạng xã hội" className="flex flex-wrap gap-2 mt-3 justify-center sm:justify-start">
      {links.map(({ key, label, icon: Icon }) => (
        <li key={key}>
          <a
            href={user.socialLinks![key]}
            target="_blank"
            rel="noreferrer noopener nofollow"
            aria-label={label}
            title={label}
            className="w-9 h-9 rounded-full bg-slate-100 hover:bg-blue-100 hover:text-blue-600 text-slate-600 flex items-center justify-center transition-colors"
          >
            <Icon className="w-4 h-4" />
          </a>
        </li>
      ))}
    </ul>
  );
};

interface CountsLineProps {
  isMe: boolean;
  friendsCount: number;
  postsCount: number;
  stats: FollowStats | null;
}

/** Dòng "12 bạn bè · 30 bài viết · 5 đang theo dõi · 8 người theo dõi". */
const CountsLine: React.FC<CountsLineProps> = ({
  isMe,
  friendsCount,
  postsCount,
  stats,
}) => {
  const { following } = useSocial();
  // Trang của mình: số "đang theo dõi" lấy từ danh sách đã có nên cập nhật ngay khi bấm theo dõi ai đó
  const followingCount = isMe ? following.length : stats?.followingCount;
  return (
    <p className="text-xs text-slate-500 mt-3">
      <b className="text-slate-700">{friendsCount}</b> bạn bè · <b className="text-slate-700">{postsCount}</b> bài viết
      {stats && (
        <>
          {' · '}
          <b className="text-slate-700">{followingCount}</b> đang theo dõi ·{' '}
          <b className="text-slate-700">{stats.followersCount}</b> người theo dõi
        </>
      )}
    </p>
  );
};

/** Phần đầu trang cá nhân: ảnh bìa, ảnh đại diện, tên, các nút, tiểu sử, mạng xã hội, số liệu và thanh tab. */
export const ProfileHeader: React.FC<ProfileHeaderProps> = (props) => {
  const { user, isMe, friendsCount, postsCount, stats, onFollowersChange, tab, onChangeTab } = props;
  return (
    <div className="card rounded-2xl overflow-hidden mb-5">
      <div className="h-40 sm:h-56 lg:h-64 bg-gradient-to-r from-blue-600 to-purple-600">
        {user.coverImage && <img src={user.coverImage} alt="" className="w-full h-full object-cover" />}
      </div>

      <div className="px-4 sm:px-6 pb-4 sm:pb-6">
        {/* Giống trang nhóm / trang: ảnh đại diện nhô lên ảnh bìa, tên bên phải, các nút cuối hàng (hết chỗ thì xuống dòng) */}
        <div className="flex flex-col sm:flex-row sm:flex-wrap items-center sm:items-end gap-x-5 gap-y-3">
          <div className="shrink-0 -mt-14 sm:-mt-16">
            <AvatarFrame frame={user.avatarFrame} className="shadow-xl">
              <img
                src={user.avatar}
                alt=""
                className="w-28 h-28 sm:w-32 sm:h-32 rounded-full object-cover border-4 border-white bg-slate-200 shrink-0"
              />
            </AvatarFrame>
          </div>
          <div className="min-w-0 sm:flex-1 sm:basis-56 text-center sm:text-left sm:pb-1">
            <h1 className="text-2xl font-bold tracking-tight text-slate-900 break-words">{user.name}</h1>
            <p className="text-xs text-slate-500">@{user.username}</p>
          </div>
          <div className="flex gap-2 flex-wrap justify-center sm:ml-auto sm:pb-1">
            {isMe ? (
              <Link to="/settings/profile" className="btn-primary">
                <Edit3 className="w-4 h-4" /> Chỉnh sửa trang cá nhân
              </Link>
            ) : (
              <ProfileActions user={user} onFollowersChange={onFollowersChange} />
            )}
          </div>
        </div>

        <div className="text-center sm:text-left">
          {user.bio && <p className="text-sm text-slate-700 mt-4 whitespace-pre-line break-words">{user.bio}</p>}
          <SocialLinks user={user} />
          <CountsLine isMe={isMe} friendsCount={friendsCount} postsCount={postsCount} stats={stats} />
        </div>

        <div className="flex gap-1 border-t border-slate-100 mt-5 pt-3 overflow-x-auto no-scrollbar scroll-fade-x">
          <TabButton icon={FileText} active={tab === 'posts'} onClick={() => onChangeTab('posts')}>
            Bài viết
          </TabButton>
          <TabButton icon={Users} active={tab === 'friends'} onClick={() => onChangeTab('friends')}>
            Bạn bè ({friendsCount})
          </TabButton>
          <TabButton icon={ImageIcon} active={tab === 'photos'} onClick={() => onChangeTab('photos')}>
            Hình ảnh
          </TabButton>
          <TabButton icon={Info} active={tab === 'about'} onClick={() => onChangeTab('about')}>
            Giới thiệu
          </TabButton>
        </div>
      </div>
    </div>
  );
};
