import React from 'react';
import { Link } from 'react-router-dom';
import { Globe, Lock, Users } from 'lucide-react';
import { Post } from '../../../types';
import { feelingText, timeAgo } from '../../../utils/format';
import { AvatarFrame, SquareAvatar, UserLinks } from '../../ui';

// Phần đầu của thẻ bài viết: ảnh + tên người đăng (hoặc của Trang), dòng thời gian / quyền riêng tư; `children` là menu "...".
// Trên bảng tin trang chủ, mỗi loại bài hiện một kiểu: bài nhóm hiện ảnh + tên nhóm (người đăng ở dòng dưới), bài Trang hiện ảnh vuông
// của Trang, bài của người mình theo dõi / bài gợi ý có thêm nhãn nhỏ cạnh thời gian.

const PRIVACY_ICONS = { public: Globe, friends: Users, only_me: Lock };
const PRIVACY_LABELS = { public: 'Công khai', friends: 'Bạn bè', only_me: 'Chỉ mình tôi' };

interface AuthorAvatarProps {
  post: Post;
  link: string;
}

/** Ảnh và tên người đăng. Bài của Trang thì hiện ảnh vuông và tên của Trang. */
const AuthorAvatar: React.FC<AuthorAvatarProps> = ({ post, link }) => {
  const label = post.pageId ? `Trang ${post.pageName}` : `Trang cá nhân của ${post.author.name}`;
  return (
    <Link to={link} aria-label={label}>
      {post.pageId ? (
        <SquareAvatar item={{ name: post.pageName || '?', avatar: post.pageAvatar }} size="w-11 h-11" />
      ) : (
        <AvatarFrame frame={post.author.avatarFrame}>
          <img src={post.author.avatar} alt="" loading="lazy" className="w-11 h-11 rounded-full object-cover shrink-0" />
        </AvatarFrame>
      )}
    </Link>
  );
};

interface AuthorLineProps {
  post: Post;
  link: string;
  pageAdmin: boolean;
}

/** Dòng tên: "A ➜ B" (đăng lên tường của B), "cùng với C, D" (gắn thẻ), cảm xúc / hoạt động. */
const AuthorLine: React.FC<AuthorLineProps> = ({ post, link, pageAdmin }) => (
  <div>
    <Link to={link} className="tap-area font-semibold text-slate-900 hover:text-blue-600 break-words">
      {post.pageId ? post.pageName : post.author.name}
    </Link>
    {post.pageId && pageAdmin && <span className="text-xs text-slate-500"> · đăng bởi {post.author.name}</span>}
    {post.wallOwnerId && (
      <span className="text-xs text-slate-500">
        {' ➜ '}
        <UserLinks users={[{ id: post.wallOwnerId, name: post.wallOwnerName || '' }]} />
      </span>
    )}
    {!!post.taggedUsers?.length && (
      <span className="text-xs text-slate-500">
        {' cùng với '}
        <UserLinks users={post.taggedUsers} />
      </span>
    )}
    {post.feeling && <span className="text-xs text-slate-500"> {feelingText(post.feeling)}</span>}
  </div>
);

/** Nhãn nhỏ theo nguồn bài (chỉ có trên bảng tin trang chủ). */
function sourceLabel(post: Post) {
  if (post.feedSource === 'following') return 'Đang theo dõi';
  if (post.feedSource === 'interest' || post.feedSource === 'suggested') return 'Gợi ý cho bạn';
  return undefined;
}

interface GroupHeadingProps {
  post: Post;
  meta: React.ReactNode; // dòng thời gian / quyền riêng tư
}

/** Bài nhóm trên bảng tin: ảnh nhóm (kèm ảnh nhỏ của người đăng ở góc), tên nhóm, rồi tên người đăng ở dòng dưới. */
const GroupHeading: React.FC<GroupHeadingProps> = ({ post, meta }) => (
  <>
    <Link to={`/groups/${post.groupId}`} aria-label={`Nhóm ${post.groupName}`} className="relative shrink-0">
      <SquareAvatar item={{ name: post.groupName || '?', avatar: post.groupAvatar }} size="w-11 h-11" />
      <img src={post.author.avatar} alt="" className="absolute -bottom-1 -right-1 w-6 h-6 rounded-full border-2 border-white object-cover" />
    </Link>
    <div className="min-w-0 text-sm">
      <Link to={`/groups/${post.groupId}`} className="tap-area font-semibold text-slate-900 hover:text-blue-600 break-words">
        {post.groupName}
      </Link>
      <div className="text-xs text-slate-500">
        <Link to={`/profile/${post.author.id}`} className="font-semibold text-slate-600 hover:underline">
          {post.author.name}
        </Link>
        {post.feeling && <span> {feelingText(post.feeling)}</span>}
      </div>
      {meta}
    </div>
  </>
);

interface MetaLineProps {
  post: Post;
  onShowHistory: () => void;
}

/** Dòng nhỏ bên dưới tên: thông báo / đã ghim, thời gian, (đã chỉnh sửa), quyền riêng tư, chờ duyệt, địa điểm. */
const MetaLine: React.FC<MetaLineProps> = ({ post, onShowHistory }) => {
  const isGroupPost = !!post.groupId;
  const PrivacyIcon = isGroupPost ? Users : PRIVACY_ICONS[post.privacy];
  const privacyLabel = isGroupPost ? `Bài viết trong nhóm ${post.groupName || ''}`.trim() : PRIVACY_LABELS[post.privacy];
  return (
    <div className="flex items-center flex-wrap gap-x-1.5 text-xs text-slate-400 mt-0.5">
      {post.announcement && <span className="text-amber-600 font-semibold">📢 Thông báo ·</span>}
      {post.pinned && <span className="text-blue-600 font-semibold">📌 Đã ghim ·</span>}
      <span>{timeAgo(post.createdAt)}</span>
      {post.updatedAt && (
        <button onClick={onShowHistory} className="italic hover:underline" title="Xem lịch sử chỉnh sửa">
          (đã chỉnh sửa)
        </button>
      )}
      <span>·</span>
      <span title={privacyLabel} className="inline-flex">
        <PrivacyIcon className="w-3.5 h-3.5" />
      </span>
      {post.groupStatus === 'pending' && <span className="text-amber-600 font-semibold">· Đang chờ duyệt</span>}
      {post.location && <span>· 📍 {post.location}</span>}
      {sourceLabel(post) && <span className="text-blue-600 font-semibold">· {sourceLabel(post)}</span>}
    </div>
  );
};

interface PostHeaderProps {
  post: Post;
  pageAdmin: boolean;
  onShowHistory: () => void;
  children: React.ReactNode;
}

export const PostHeader: React.FC<PostHeaderProps> = ({ post, pageAdmin, onShowHistory, children }) => {
  const link = post.pageId ? `/pages/${post.pageId}` : `/profile/${post.author.id}`;
  if (post.feedSource === 'group' && post.groupId) {
    return (
      <div className="p-5 pb-3 flex items-start justify-between">
        <div className="flex items-start gap-3 min-w-0">
          <GroupHeading post={post} meta={<MetaLine post={post} onShowHistory={onShowHistory} />} />
        </div>
        {children}
      </div>
    );
  }
  return (
    <div className="p-5 pb-3 flex items-start justify-between">
      <div className="flex items-center gap-3 min-w-0">
        <AuthorAvatar post={post} link={link} />
        <div className="min-w-0 text-sm">
          <AuthorLine post={post} link={link} pageAdmin={pageAdmin} />
          <MetaLine post={post} onShowHistory={onShowHistory} />
        </div>
      </div>
      {children}
    </div>
  );
};
