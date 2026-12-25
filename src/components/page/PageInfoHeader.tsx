import React, { useState } from 'react';
import { ExternalLink, Flag, MessageCircle, UserPlus } from 'lucide-react';
import { Page } from '../../types';
import { api } from '../../utils/api';
import { CTA_LABELS } from '../../utils/community';
import { useManageAction } from '../../hooks/useManageAction';
import { useSocial } from '../../context/SocialContext';
import { useChatWindows } from '../../context/ChatWindowsContext';
import { SquareAvatar } from '../ui';
import { ReportButton } from '../common/SystemReport';
import { Stars, TopicBadges } from '../common/CommunityUi';
import { InviteFriendsDialog } from '../common/InviteFriendsDialog';
import { categoryLabel, PAGE_ROLE_LABELS } from './pageUi';

interface PageInfoHeaderProps {
  page: Page;
  reload: () => Promise<void>;
}

/**
 * Phần đầu trang của một Trang: ảnh bìa, ảnh, tên, danh mục, số người theo dõi, điểm đánh giá, vai trò của mình,
 * nút báo cáo, nút hành động (vd "Đặt hàng"), nút Theo dõi.
 * Người ngoài đội quản lý có nút "Nhắn tin" (nhắn cho trang); người theo dõi / đội quản lý có nút "Mời bạn bè".
 */
export const PageInfoHeader: React.FC<PageInfoHeaderProps> = ({ page, reload }) => {
  const { act, busy } = useManageAction(reload);
  const { messagePage } = useSocial();
  const { openChat } = useChatWindows();
  const [inviting, setInviting] = useState(false);
  const canInvite = page.isFollowing || !!page.myRole;

  const message = async () => {
    const conversationId = await messagePage(page.id);
    if (conversationId) openChat(conversationId);
  };

  const toggleFollow = () => {
    if (page.isFollowing) return act(() => api.delete(`/pages/${page.id}/follow`), `Đã bỏ theo dõi ${page.name}.`);
    return act(() => api.post(`/pages/${page.id}/follow`), `Đã theo dõi ${page.name}.`);
  };

  return (
    <div className="card overflow-hidden mb-5">
      <div className="h-36 sm:h-52 bg-gradient-to-r from-rose-500 to-orange-400">
        {page.cover && <img src={page.cover} alt="" className="w-full h-full object-cover" />}
      </div>
      <div className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center gap-4">
        <SquareAvatar item={page} size="size-20 sm:size-24 -mt-12 sm:-mt-14 border-4 border-white shadow-md" className="text-3xl" />
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 break-words">{page.name}</h1>
          <p className="mt-1 text-xs text-slate-500">
            {categoryLabel(page.category)} · <span>{page.followersCount} người theo dõi</span>
            {!!page.ratingCount && (
              <span className="inline-flex items-center gap-1 ml-2 align-middle">
                <Stars value={page.ratingAvg ?? 0} className="w-3.5 h-3.5" /> {page.ratingAvg?.toFixed(1)} ({page.ratingCount})
              </span>
            )}
            {page.myRole && (
              <span className="ml-2 font-semibold text-blue-700 bg-blue-50 rounded-full px-2 py-0.5">
                {PAGE_ROLE_LABELS[page.myRole]}
              </span>
            )}
          </p>
          <div className="mt-1.5">
            <TopicBadges topics={page.topics} />
          </div>
        </div>
        <div className="flex flex-wrap gap-2 shrink-0">
          {page.myRole !== 'owner' && (
            <ReportButton targetType="page" targetId={page.id} label="Báo cáo trang" className="icon-btn">
              <Flag className="w-4 h-4" />
            </ReportButton>
          )}
          {page.cta && (
            <a href={page.cta.url} target="_blank" rel="noreferrer noopener" className="btn-secondary">
              {CTA_LABELS[page.cta.label]} <ExternalLink className="w-4 h-4" />
            </a>
          )}
          {!page.myRole && (
            <button onClick={message} className="btn-secondary">
              <MessageCircle className="w-4 h-4" /> Nhắn tin
            </button>
          )}
          {canInvite && (
            <button onClick={() => setInviting(true)} className="btn-secondary">
              <UserPlus className="w-4 h-4" /> Mời bạn bè
            </button>
          )}
          <button
            onClick={toggleFollow}
            disabled={busy}
            aria-pressed={page.isFollowing}
            className={`${page.isFollowing ? 'btn-secondary' : 'btn-primary'} btn-stable`}
          >
            {page.isFollowing ? 'Đang theo dõi' : 'Theo dõi'}
          </button>
        </div>
      </div>
      {inviting && (
        <InviteFriendsDialog
          label="Mời bạn bè theo dõi trang"
          title={`Mời bạn bè theo dõi ${page.name}`}
          path={`/pages/${page.id}/invites`}
          onClose={() => setInviting(false)}
        />
      )}
    </div>
  );
};
