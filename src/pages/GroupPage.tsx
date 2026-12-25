import React, { useEffect, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { CalendarDays, FileText, Image, Info, ShieldCheck, Users } from 'lucide-react';
import { CountBadge, ErrorState, PageLoading, TabButton } from '../components/ui';
import { useGroup } from '../components/group/useGroup';
import { useHighlightSection } from '../components/group/useHighlightSection';
import { GroupHeader } from '../components/group/GroupHeader';
import { GroupPostsTab } from '../components/group/GroupPostsTab';
import { GroupAboutTab } from '../components/group/GroupAboutTab';
import { EventsTab } from '../components/events/EventsTab';
import { GroupMembersTab } from '../components/group/GroupMembersTab';
import { GroupAdminTab } from '../components/group/GroupAdminTab';
import { GroupPhotosTab } from '../components/group/GroupPhotosTab';

// Trang một nhóm (/groups/:id): ảnh bìa, tên, nút Tham gia / Rời nhóm, và các tab
// Bài viết · Ảnh · Sự kiện · Thành viên · Giới thiệu (mô tả + nội quy) · Quản trị (chỉ chủ nhóm / quản trị viên).
// Nhóm riêng tư: người chưa tham gia chỉ thấy thông tin cơ bản, không xem được bài viết và thành viên.
// Các phần của trang nằm trong thư mục components/group/.

type Tab = 'posts' | 'photos' | 'events' | 'members' | 'about' | 'admin';

export const GroupPage: React.FC = () => {
  const { id = '' } = useParams();
  const { group, status, notFoundText, load } = useGroup(id);

  // ?tab=admin (từ thông báo xin vào nhóm / bài chờ duyệt / báo cáo) mở thẳng tab Quản trị;
  // ?focus=join-requests | pending-posts | reports là mục cần cuộn tới trong tab đó
  const [searchParams] = useSearchParams();
  const initialTab: Tab = searchParams.get('tab') === 'admin' ? 'admin' : 'posts';
  const focusSection = searchParams.get('focus');
  const [tab, setTab] = useState<Tab>(initialTab);

  // Đổi sang nhóm khác (hoặc bấm thông báo khác) → về tab ban đầu
  useEffect(() => {
    setTab(initialTab);
  }, [id, initialTab]);

  useHighlightSection(status === 'ready' && tab === 'admin' && focusSection ? `group-${focusSection}` : null);

  if (status === 'loading') return <PageLoading text="Đang tải nhóm..." />;
  if (status === 'error' || !group) {
    if (notFoundText) {
      return <ErrorState title={notFoundText} description="Nhóm có thể đã bị xoá hoặc bạn không có quyền xem." onRetry={load} />;
    }
    return <ErrorState title="Không tải được nhóm" onRetry={load} />;
  }

  const isAdmin = group.myRole === 'owner' || group.myRole === 'admin';
  // Số việc quản trị đang chờ: người xin vào + bài chờ duyệt + báo cáo chưa xử lý
  const adminCount = (group.pendingMembersCount ?? 0) + (group.pendingPostsCount ?? 0) + (group.openReportsCount ?? 0);

  return (
    <div className="page-wide">
      <GroupHeader group={group} reload={load} onLeft={() => setTab('posts')} />

      <div className="card p-2 mb-5">
        <div className="flex gap-1 overflow-x-auto no-scrollbar scroll-fade-x" role="group" aria-label="Các mục của nhóm">
          <TabButton icon={FileText} active={tab === 'posts'} onClick={() => setTab('posts')}>
            Bài viết
          </TabButton>
          <TabButton icon={Image} active={tab === 'photos'} onClick={() => setTab('photos')}>
            Ảnh
          </TabButton>
          <TabButton icon={CalendarDays} active={tab === 'events'} onClick={() => setTab('events')}>
            Sự kiện
          </TabButton>
          <TabButton icon={Users} active={tab === 'members'} onClick={() => setTab('members')}>
            Thành viên
          </TabButton>
          <TabButton icon={Info} active={tab === 'about'} onClick={() => setTab('about')}>
            Giới thiệu
          </TabButton>
          {isAdmin && (
            <TabButton icon={ShieldCheck} active={tab === 'admin'} onClick={() => setTab('admin')}>
              Quản trị <CountBadge count={adminCount} />
            </TabButton>
          )}
        </div>
      </div>

      {/* Tab Bài viết: thẻ giới thiệu bên trái + bài viết bên phải (giống trang cá nhân); tab khác: một cột ở giữa */}
      {tab === 'posts' && (
        <div className="profile-layout">
          <aside className="profile-side hidden lg:block" aria-label="Giới thiệu nhóm">
            <GroupAboutTab group={group} />
          </aside>
          <div className="min-w-0">
            <GroupPostsTab group={group} />
          </div>
        </div>
      )}
      {tab !== 'posts' && (
        <div className="max-w-3xl mx-auto">
          {tab === 'photos' && <GroupPhotosTab group={group} />}
          {tab === 'events' && <EventsTab owner={{ type: 'group', id: group.id }} canManage={isAdmin} canRsvp={group.myStatus === 'active'} />}
          {tab === 'members' && <GroupMembersTab group={group} reload={load} />}
          {tab === 'about' && <GroupAboutTab group={group} />}
          {tab === 'admin' && isAdmin && <GroupAdminTab group={group} reload={load} />}
        </div>
      )}
    </div>
  );
};
