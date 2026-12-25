import React from 'react';
import { Link } from 'react-router-dom';
import { Group } from '../../types';
import { SquareAvatar } from '../ui';
import { ReasonLine, TopicBadges } from '../common/CommunityUi';
import { GroupPrivacyBadge } from './groupUi';

// Thẻ giới thiệu một nhóm (ảnh bìa, tên, số thành viên, chủ đề...) và lưới các thẻ, dùng ở trang danh sách nhóm (/groups).

interface GroupCardProps {
  group: Group;
}

export const GroupCard: React.FC<GroupCardProps> = ({ group }) => (
  <Link to={`/groups/${group.id}`} className="card w-full overflow-hidden flex flex-col hover:border-blue-300 hover:shadow-md transition">
    <div className="h-20 bg-gradient-to-r from-blue-600 to-violet-600">
      {group.cover && <img src={group.cover} alt="" loading="lazy" className="w-full h-full object-cover" />}
    </div>
    <div className="p-4 pt-0 flex-1 flex flex-col">
      <SquareAvatar item={group} size="size-14 -mt-7 border-4 border-white shadow" className="text-xl" />
      <h3 className="mt-2 text-sm font-semibold text-slate-900 break-words line-clamp-2">{group.name}</h3>
      <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500">
        <GroupPrivacyBadge privacy={group.privacy} />
        <span>· {group.membersCount} thành viên</span>
      </div>
      {group.description && <p className="mt-2 text-xs text-slate-500 line-clamp-2 break-words">{group.description}</p>}
      <div className="mt-2">
        <TopicBadges topics={group.topics} limit={2} />
      </div>
      <ReasonLine reasons={group.reasons} />
      {group.myStatus === 'pending' && <p className="mt-2 text-xs font-semibold text-amber-600">Đã gửi yêu cầu · đang chờ duyệt</p>}
      {group.myStatus === 'invited' && <p className="mt-2 text-xs font-semibold text-blue-600">Bạn được mời tham gia nhóm này</p>}
    </div>
  </Link>
);

interface GroupGridProps {
  groups: Group[];
}

/** Lưới thẻ nhóm: 1 cột trên điện thoại, 2 cột màn vừa, 3 cột màn lớn. */
export const GroupGrid: React.FC<GroupGridProps> = ({ groups }) => (
  <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
    {groups.map((group) => (
      <li key={group.id} className="flex">
        <GroupCard group={group} />
      </li>
    ))}
  </ul>
);
