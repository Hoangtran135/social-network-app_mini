import React from 'react';
import { Group } from '../../types';
import { JoinRequests } from './admin/JoinRequestsSection';
import { PendingPosts } from './admin/PendingPostsSection';
import { Reports } from './admin/ReportsSection';
import { GroupSettings } from './admin/GroupSettingsSection';
import { BannedSection } from './admin/BannedSection';
import { GroupStatsSection } from './admin/GroupStatsSection';

// Tab "Quản trị" của trang nhóm (chủ nhóm + quản trị viên): yêu cầu tham gia, bài chờ duyệt, báo cáo, thống kê,
// người bị cấm và cài đặt nhóm.
// Mỗi mục là một file riêng trong thư mục admin/.

interface GroupAdminTabProps {
  group: Group;
  reload: () => void;
}

export const GroupAdminTab: React.FC<GroupAdminTabProps> = ({ group, reload }) => (
  <div className="space-y-5">
    <JoinRequests group={group} reload={reload} />
    <PendingPosts group={group} reload={reload} />
    <Reports group={group} reload={reload} />
    <GroupStatsSection group={group} />
    <BannedSection group={group} />
    <GroupSettings group={group} reload={reload} />
  </div>
);
