import React, { useState } from 'react';
import { Briefcase, Cake, CalendarDays, FileText, Globe, GraduationCap, Heart, MapPin } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { PostPages } from '../../hooks/usePostPages';
import { User } from '../../types';
import { RELATIONSHIP_LABELS, formatBirthday } from '../../utils/profileInfo';
import { EmptyState } from '../ui';
import { CreatePostBox } from '../post/CreatePostBox';
import { PostPageList } from '../post/PostPageList';
import { PostFormModal } from '../post/PostFormModal';

interface InfoRowProps {
  icon: React.ElementType;
  children?: React.ReactNode;
}

/** Một dòng thông tin có icon (nơi làm việc, học vấn...). Không có giá trị thì không hiện. */
const InfoRow: React.FC<InfoRowProps> = ({ icon: Icon, children }) => {
  if (!children) return null;
  return (
    <li className="flex items-start gap-2.5 text-sm text-slate-700">
      <Icon className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
      <span className="min-w-0 break-words">{children}</span>
    </li>
  );
};

interface IntroCardProps {
  user: User;
  isMe: boolean;
}

/** Thẻ giới thiệu nhanh bên trái danh sách bài (dính lại khi cuộn trên màn hình lớn). */
const IntroCard: React.FC<IntroCardProps> = ({ user, isMe }) => {
  const joined = new Date(user.joinDate).toLocaleDateString('vi-VN');
  const introFields = [user.workplace, user.education, user.location, user.website, user.birthday, user.relationship];
  const hasIntro = introFields.some(Boolean); // có ít nhất một dòng giới thiệu (không thì hiện câu nhắc)
  const emptyText = isMe ? 'Hãy thêm thông tin để mọi người hiểu bạn hơn.' : 'Chưa có thông tin giới thiệu.';
  return (
    <aside className="profile-side card p-5">
      <h2 className="section-title mb-3">Giới thiệu</h2>
      <ul className="space-y-3">
        <InfoRow icon={Briefcase}>{user.workplace && `Làm việc tại ${user.workplace}`}</InfoRow>
        <InfoRow icon={GraduationCap}>{user.education && `Học tại ${user.education}`}</InfoRow>
        <InfoRow icon={MapPin}>{user.location && `Sống tại ${user.location}`}</InfoRow>
        <InfoRow icon={Globe}>{user.website}</InfoRow>
        <InfoRow icon={Cake}>{user.birthday && `Sinh nhật ${formatBirthday(user.birthday)}`}</InfoRow>
        <InfoRow icon={Heart}>{user.relationship && RELATIONSHIP_LABELS[user.relationship]}</InfoRow>
        <InfoRow icon={CalendarDays}>Tham gia {joined}</InfoRow>
      </ul>
      {!hasIntro && <p className="text-xs text-slate-400 mt-3">{emptyText}</p>}
    </aside>
  );
};

interface ProfilePostsTabProps {
  user: User;
  isMe: boolean;
  pages: PostPages;
}

/** Tab "Bài viết": 2 cột trên màn hình lớn — thẻ giới thiệu bên trái, ô đăng bài và danh sách bài bên phải. */
export const ProfilePostsTab: React.FC<ProfilePostsTabProps> = ({ user, isMe, pages }) => {
  const { friends } = useSocial();
  const [isPosting, setIsPosting] = useState(false);
  const isFriend = friends.some((friend) => friend.id === user.id);
  const canPost = isMe || isFriend; // chỉ chính mình hoặc bạn bè mới được đăng bài lên tường
  const placeholder = isMe ? undefined : `Viết gì đó cho ${user.name}...`;

  return (
    <div className="profile-layout">
      <IntroCard user={user} isMe={isMe} />
      <div className="min-w-0">
        {canPost && <CreatePostBox placeholder={placeholder} onClick={() => setIsPosting(true)} />}
        <PostPageList
          pages={pages}
          errorTitle="Không tải được bài viết"
          empty={<EmptyState icon={FileText} title="Chưa có bài viết nào" />}
        />
      </div>
      {/* Đăng lên tường người khác thì truyền wallOwner */}
      {isPosting && <PostFormModal wallOwner={isMe ? undefined : user} onClose={() => setIsPosting(false)} />}
    </div>
  );
};
