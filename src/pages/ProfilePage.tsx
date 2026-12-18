import React, { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Info } from 'lucide-react';
import { EmptyState, PageLoading } from '../components/ui';
import { usePostPages } from '../hooks/usePostPages';
import { byPinnedThenNewest } from '../utils/postOrder';
import { Post } from '../types';
import { useProfileData } from '../components/profile/useProfileData';
import { ProfileTab, toProfileTab } from '../components/profile/profileTabs';
import { ProfileHeader } from '../components/profile/ProfileHeader';
import { ProfilePostsTab } from '../components/profile/ProfilePostsTab';
import { ProfileFriendsTab } from '../components/profile/ProfileFriendsTab';
import { ProfilePhotosTab } from '../components/profile/ProfilePhotosTab';
import { ProfileAboutTab } from '../components/profile/ProfileAboutTab';

// Trang cá nhân (/profile/:id): ảnh bìa, ảnh đại diện, thông tin, các nút (kết bạn, nhắn tin, chặn — hoặc sửa hồ sơ nếu là mình)
// và 4 tab: bài viết, bạn bè, hình ảnh, giới thiệu. Mở thẳng một tab bằng ?tab=photos.
// Các phần của trang nằm trong thư mục components/profile/.

export const ProfilePage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const [params] = useSearchParams();
  const tabParam = params.get('tab');
  const [tab, setTab] = useState<ProfileTab>(toProfileTab(tabParam));
  const profile = useProfileData(id);

  // Bài của người này + bài người khác đăng lên tường họ (không gồm bài trong nhóm, trên Trang, reel); bài ghim lên đầu.
  // Tải theo trang: 20 bài một lần, nút "Xem thêm".
  const belongsToProfile = (post: Post) =>
    !post.groupId && !post.kind && !post.pageId && (post.author.id === id || post.wallOwnerId === id);
  const pages = usePostPages(`/users/${id}/posts`, belongsToProfile, byPinnedThenNewest);

  // Đổi người xem, hoặc bấm lối tắt có ?tab= (vd "Ảnh của tôi" ở sidebar) khi đang ở trang cá nhân → chuyển đúng tab
  useEffect(() => {
    setTab(toProfileTab(tabParam));
  }, [id, tabParam]);

  const { user } = profile;
  if (user === undefined) return <PageLoading text="Đang tải hồ sơ..." />;
  if (user === null) {
    return (
      <EmptyState icon={Info} title="Không tìm thấy người dùng" description="Trang cá nhân này không tồn tại hoặc đã bị chặn.">
        <Link to="/" className="btn-primary">
          Quay lại Bảng tin
        </Link>
      </EmptyState>
    );
  }

  return (
    <div className="page-wide">
      <ProfileHeader
        user={user}
        isMe={profile.isMe}
        friendsCount={profile.userFriends.length}
        postsCount={pages.count}
        stats={profile.stats}
        onFollowersChange={profile.setFollowersCount}
        tab={tab}
        onChangeTab={setTab}
      />
      {tab === 'posts' && <ProfilePostsTab user={user} isMe={profile.isMe} pages={pages} />}
      {tab === 'friends' && <ProfileFriendsTab friends={profile.userFriends} />}
      {tab === 'photos' && <ProfilePhotosTab pages={pages} />}
      {tab === 'about' && <ProfileAboutTab user={user} isMe={profile.isMe} />}
    </div>
  );
};
