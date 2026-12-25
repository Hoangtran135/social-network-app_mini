import React, { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { CalendarDays, FileText, Info, Settings, Star } from 'lucide-react';
import { ErrorState, PageLoading, TabButton } from '../components/ui';
import { usePage } from '../components/page/usePage';
import { PageInfoHeader } from '../components/page/PageInfoHeader';
import { PagePostsTab } from '../components/page/PagePostsTab';
import { PageAboutTab } from '../components/page/PageAboutTab';
import { PageReviews } from '../components/page/PageReviews';
import { PageAdminTab } from '../components/page/PageAdminTab';
import { isPageEditor } from '../components/page/pageUi';
import { EventsTab } from '../components/events/EventsTab';

// Trang một Trang / fanpage (/pages/:id): ảnh bìa, tên, danh mục, số người theo dõi, nút Theo dõi / Nhắn tin / Mời bạn bè,
// và các tab Bài viết (đội quản lý đăng bài với tư cách trang) · Giới thiệu · Sự kiện · Đánh giá · Quản trị (chỉ đội quản lý).
// Các phần của trang nằm trong thư mục components/page/.

type Tab = 'posts' | 'about' | 'events' | 'reviews' | 'admin';

export const PagePage: React.FC = () => {
  const { id = '' } = useParams();
  const { page, status, notFoundText, load } = usePage(id);
  const [tab, setTab] = useState<Tab>('posts');

  // Sang Trang khác thì về tab Bài viết
  useEffect(() => {
    setTab('posts');
  }, [id]);

  if (status === 'loading') return <PageLoading text="Đang tải trang..." />;
  if (status === 'error' || !page) {
    if (notFoundText) return <ErrorState title={notFoundText} description="Trang có thể đã bị xoá." onRetry={load} />;
    return <ErrorState title="Không tải được trang" onRetry={load} />;
  }

  return (
    <div className="page-wide">
      <PageInfoHeader page={page} reload={load} />

      <div className="card p-2 mb-5">
        <div className="flex gap-1 overflow-x-auto no-scrollbar scroll-fade-x" role="group" aria-label="Các mục của trang">
          <TabButton icon={FileText} active={tab === 'posts'} onClick={() => setTab('posts')}>
            Bài viết
          </TabButton>
          <TabButton icon={Info} active={tab === 'about'} onClick={() => setTab('about')}>
            Giới thiệu
          </TabButton>
          <TabButton icon={CalendarDays} active={tab === 'events'} onClick={() => setTab('events')}>
            Sự kiện
          </TabButton>
          <TabButton icon={Star} active={tab === 'reviews'} onClick={() => setTab('reviews')}>
            Đánh giá{!!page.ratingCount && ` (${page.ratingCount})`}
          </TabButton>
          {page.myRole && (
            <TabButton icon={Settings} active={tab === 'admin'} onClick={() => setTab('admin')}>
              Quản trị
            </TabButton>
          )}
        </div>
      </div>

      {/* Tab Bài viết: thẻ giới thiệu bên trái + bài viết bên phải (giống trang cá nhân); tab khác: một cột ở giữa */}
      {tab === 'posts' && (
        <div className="profile-layout">
          <aside className="profile-side hidden lg:block" aria-label="Giới thiệu trang">
            <PageAboutTab page={page} />
          </aside>
          <div className="min-w-0">
            <PagePostsTab page={page} />
          </div>
        </div>
      )}
      {tab !== 'posts' && (
        <div className="max-w-3xl mx-auto">
          {tab === 'about' && <PageAboutTab page={page} />}
          {tab === 'events' && <EventsTab owner={{ type: 'page', id: page.id }} canManage={isPageEditor(page)} canRsvp />}
          {tab === 'reviews' && <PageReviews page={page} reload={load} />}
          {tab === 'admin' && page.myRole && <PageAdminTab page={page} reload={load} />}
        </div>
      )}
    </div>
  );
};
