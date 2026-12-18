import React from 'react';
import { Flag, Users } from 'lucide-react';
import { Group } from '../../types';
import { SquareAvatar } from '../ui';
import { ReportButton } from '../common/SystemReport';
import { TopicBadges } from '../common/CommunityUi';
import { GroupPrivacyBadge, RoleBadge } from './groupUi';
import { GroupJoinButtons } from './GroupJoinButtons';

interface GroupHeaderProps {
  group: Group;
  reload: () => Promise<void>;
  onLeft: () => void;
}

/** Phần đầu trang nhóm: ảnh bìa, ảnh nhóm, tên, quyền riêng tư, số thành viên, vai trò của mình, các nút. */
export const GroupHeader: React.FC<GroupHeaderProps> = ({
  group,
  reload,
  onLeft,
}) => (
  <div className="card overflow-hidden mb-5">
    <div className="h-36 sm:h-52 bg-gradient-to-r from-blue-600 to-violet-600">
      {group.cover && <img src={group.cover} alt="" className="w-full h-full object-cover" />}
    </div>
    <div className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-4">
      <SquareAvatar item={group} size="size-20 sm:size-24 -mt-12 sm:-mt-14 border-4 border-white shadow-md" className="text-3xl" />
      <div className="min-w-0 flex-1">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900 break-words">{group.name}</h1>
        <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1">
          <GroupPrivacyBadge privacy={group.privacy} />
          <span className="inline-flex items-center gap-1 text-xs text-slate-500">
            <Users className="w-3.5 h-3.5" /> {group.membersCount} thành viên
          </span>
          <RoleBadge role={group.myRole} />
          <TopicBadges topics={group.topics} />
        </div>
      </div>
      <div className="flex gap-2 shrink-0">
        {group.myRole !== 'owner' && (
          <ReportButton targetType="group" targetId={group.id} label="Báo cáo nhóm" className="icon-btn">
            <Flag className="w-4 h-4" />
          </ReportButton>
        )}
        <GroupJoinButtons group={group} reload={reload} onLeft={onLeft} />
      </div>
    </div>
    {group.myStatus === 'pending' && (
      <p className="px-4 sm:px-6 pb-4 -mt-1 text-xs text-amber-600 font-semibold">Yêu cầu của bạn đang chờ quản trị viên duyệt.</p>
    )}
  </div>
);
