import React, { useState } from 'react';
import { Ban, Flag, MessageCircle, UserPlus, Users } from 'lucide-react';
import { Group } from '../../types';
import { useSocial } from '../../context/SocialContext';
import { useChatWindows } from '../../context/ChatWindowsContext';
import { SquareAvatar } from '../ui';
import { ReportButton } from '../common/SystemReport';
import { TopicBadges } from '../common/CommunityUi';
import { GroupPrivacyBadge, RoleBadge } from './groupUi';
import { GroupJoinButtons } from './GroupJoinButtons';
import { InviteFriendsDialog } from '../common/InviteFriendsDialog';

interface GroupHeaderProps {
  group: Group;
  reload: () => Promise<void>;
  onLeft: () => void;
}

/**
 * Phần đầu trang nhóm: ảnh bìa, ảnh nhóm, tên, quyền riêng tư, số thành viên, vai trò của mình, các nút.
 * Thành viên có thêm nút "Mời" (mời bạn bè) và "Chat nhóm" (mở cuộc trò chuyện chung của nhóm).
 */
export const GroupHeader: React.FC<GroupHeaderProps> = ({ group, reload, onLeft }) => {
  const { openGroupChat } = useSocial();
  const { openChat } = useChatWindows();
  const [inviting, setInviting] = useState(false);
  const isMember = group.myStatus === 'active';

  const chat = async () => {
    const conversationId = await openGroupChat(group.id);
    if (conversationId) openChat(conversationId);
  };

  return (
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
        <div className="flex flex-wrap gap-2 shrink-0">
          {isMember && (
            <>
              <button onClick={() => setInviting(true)} className="btn-primary">
                <UserPlus className="w-4 h-4" /> Mời
              </button>
              <button onClick={chat} className="btn-secondary">
                <MessageCircle className="w-4 h-4" /> Chat nhóm
              </button>
            </>
          )}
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
      {group.myStatus === 'invited' && (
        <p className="px-4 sm:px-6 pb-4 -mt-1 text-xs text-blue-600 font-semibold">
          Bạn được mời tham gia nhóm này. Chấp nhận là vào nhóm luôn, không cần chờ duyệt.
        </p>
      )}
      {group.myStatus === 'banned' && (
        <p className="px-4 sm:px-6 pb-4 -mt-1 flex items-center gap-1.5 text-xs text-rose-600 font-semibold">
          <Ban className="w-3.5 h-3.5" /> Bạn đã bị quản trị viên cấm tham gia nhóm này.
        </p>
      )}
      {inviting && (
        <InviteFriendsDialog
          label="Mời bạn bè vào nhóm"
          title={`Mời bạn bè vào ${group.name}`}
          path={`/groups/${group.id}/invites`}
          onClose={() => setInviting(false)}
        />
      )}
    </div>
  );
};
