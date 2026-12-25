import React from 'react';
import { Link } from 'react-router-dom';
import { Clapperboard, FileText, Users } from 'lucide-react';
import { EventSearchResult, Group, Page, Post, User } from '../../types';
import { timeAgo } from '../../utils/format';
import { formatDateTime } from '../../utils/adminLabels';
import { postHref, snippet } from '../../utils/searchFormat';
import { Avatar, SquareAvatar } from '../ui';
import { categoryLabel } from '../page/pageUi';

// Các dòng kết quả tìm kiếm, dùng chung cho ô tìm kiếm trên Navbar (dạng gọn) và trang /search (dạng đầy đủ).
// Mỗi dòng kèm "lý do" (vd "Bạn bè", "3 bạn chung") để người dùng hiểu vì sao kết quả này xuất hiện.

interface ReasonChipsProps {
  reasons: string[];
  className?: string;
}

/** Các chip lý do hiển thị. */
const ReasonChips: React.FC<ReasonChipsProps> = ({ reasons, className = '' }) =>
  reasons.length === 0 ? null : (
    <span className={`flex flex-wrap gap-1 ${className}`}>
      {reasons.map((r) => (
        <span key={r} className="text-[11px] font-semibold text-emerald-700 bg-emerald-50 rounded-full px-2 py-0.5 whitespace-nowrap">
          {r}
        </span>
      ))}
    </span>
  );

/** Thuộc tính chung của mọi dòng kết quả tìm kiếm. dense = dòng gọn (dùng trong ô gợi ý). */
interface RowProps {
  onClick?: () => void;
  dense?: boolean;
}

interface PersonResultProps extends RowProps {
  user: User;
  reasons: string[];
}

interface GroupResultProps extends RowProps {
  group: Group;
  reasons: string[];
}

interface PageResultProps extends RowProps {
  page: Page;
  reasons: string[];
}

interface PostResultProps extends RowProps {
  post: Post;
  reasons: string[];
  query: string;
}

function rowClass(dense?: boolean) {
  return `flex items-center gap-3 hover:bg-slate-50 ${dense ? 'px-4 py-2.5' : 'p-3'}`;
}

export const PersonResult: React.FC<PersonResultProps> = ({ user, reasons, onClick, dense }) => (
  <Link to={`/profile/${user.id}`} onClick={onClick} className={rowClass(dense)}>
    <Avatar src={user.avatar} size="w-10 h-10" online={user.isOnline} />
    <div className="min-w-0 flex-1">
      <div className="text-sm font-semibold text-slate-800 truncate">{user.name}</div>
      <div className="text-xs text-slate-400 truncate">@{user.username}</div>
    </div>
    <ReasonChips reasons={dense ? reasons.slice(0, 1) : reasons} className="shrink-0 justify-end" />
  </Link>
);

export const GroupResult: React.FC<GroupResultProps> = ({ group, reasons, onClick, dense }) => (
  <Link to={`/groups/${group.id}`} onClick={onClick} className={rowClass(dense)}>
    <SquareAvatar item={group} size="size-10" />
    <div className="min-w-0 flex-1">
      <div className="text-sm font-semibold text-slate-800 truncate">{group.name}</div>
      <div className="text-xs text-slate-400 truncate">
        <Users className="inline w-3 h-3 mr-1 -mt-0.5" />
        {group.privacy === 'public' ? 'Nhóm công khai' : 'Nhóm riêng tư'} · {group.membersCount} thành viên
      </div>
    </div>
    <ReasonChips reasons={dense ? reasons.slice(0, 1) : reasons} className="shrink-0 justify-end" />
  </Link>
);

export const PageResult: React.FC<PageResultProps> = ({ page, reasons, onClick, dense }) => (
  <Link to={`/pages/${page.id}`} onClick={onClick} className={rowClass(dense)}>
    <SquareAvatar item={page} size="size-10" />
    <div className="min-w-0 flex-1">
      <div className="text-sm font-semibold text-slate-800 truncate">{page.name}</div>
      <div className="text-xs text-slate-400 truncate">
        Trang · {categoryLabel(page.category)} · {page.followersCount} người theo dõi
      </div>
    </div>
    <ReasonChips reasons={dense ? reasons.slice(0, 1) : reasons} className="shrink-0 justify-end" />
  </Link>
);

export const PostResult: React.FC<PostResultProps> = ({ post, reasons, query, onClick, dense }) => {
  const Icon = post.kind === 'reel' ? Clapperboard : FileText;
  const by = post.pageName || post.author.name;
  return (
    <Link to={postHref(post)} onClick={onClick} className={`${rowClass(dense)} items-start`}>
      <span className="size-10 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
        <Icon className="w-5 h-5" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="text-sm text-slate-800 break-words line-clamp-2">{snippet(post.content, query) || (post.kind === 'reel' ? 'Reel' : 'Bài viết')}</div>
        <div className="mt-0.5 text-xs text-slate-400 truncate">
          {by}
          {post.groupName ? ` · ${post.groupName}` : ''} · {timeAgo(post.createdAt)}
        </div>
        {!dense && <ReasonChips reasons={reasons} className="mt-1" />}
      </div>
      {dense && <ReasonChips reasons={reasons.slice(0, 1)} className="shrink-0 justify-end" />}
    </Link>
  );
};

interface DateTileProps {
  iso: string;
}

/** Ô ngày kiểu tờ lịch: tháng ở trên, ngày to ở dưới. */
const DateTile: React.FC<DateTileProps> = ({ iso }) => {
  const date = new Date(iso);
  return (
    <span className="w-12 shrink-0 rounded-xl overflow-hidden border border-slate-200 text-center bg-white" aria-hidden="true">
      <span className="block bg-rose-500 text-white text-[10px] font-bold uppercase py-0.5">Th{date.getMonth() + 1}</span>
      <span className="block text-lg font-bold text-slate-800 leading-7">{date.getDate()}</span>
    </span>
  );
};

/** Dòng kết quả sự kiện: ngày, tên, giờ, nơi tổ chức (bấm để mở nhóm / trang), số người tham gia. */
export const EventResult: React.FC<EventSearchResult> = ({ event, owner, reasons }) => {
  const ownerHref = owner.type === 'group' ? `/groups/${owner.id}` : `/pages/${owner.id}`;
  return (
    <Link to={ownerHref} className={`${rowClass(false)} items-start`} aria-label={`Sự kiện ${event.title}`}>
      <DateTile iso={event.startsAt} />
      <div className="min-w-0 flex-1">
        <div className="text-sm font-semibold text-slate-800 break-words">{event.title}</div>
        <div className="mt-0.5 text-xs text-rose-600 font-semibold">
          {event.ended ? 'Đã diễn ra · ' : ''}
          {formatDateTime(event.startsAt)}
        </div>
        <div className="mt-0.5 text-xs text-slate-500 truncate">
          {owner.type === 'group' ? 'Nhóm' : 'Trang'} {owner.name}
          {event.location ? ` · ${event.location}` : ''}
        </div>
        <div className="mt-0.5 text-xs text-slate-400">
          {event.goingCount} người sẽ tham gia · {event.interestedCount} người quan tâm
        </div>
        <ReasonChips reasons={reasons} className="mt-1" />
      </div>
    </Link>
  );
};
