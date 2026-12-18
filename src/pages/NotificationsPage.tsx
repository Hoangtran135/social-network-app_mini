import React, { useState } from 'react';
import { Bell, Sparkles } from 'lucide-react';
import { useSocial } from '../context/SocialContext';
import { useOpenNotification } from '../hooks/useOpenNotification';
import { NotificationItem } from '../types';
import { timeAgo } from '../utils/format';
import { NotificationAvatar, NotificationText } from '../components/common/NotificationParts';
import { PageHeader, EmptyState, ErrorState, ListSkeleton, TabButton } from '../components/ui';

// Trang thông báo (/notifications): lọc theo loại, đánh dấu tất cả đã đọc, tải thêm.
// Bấm vào một thông báo để mở bài viết / trang cá nhân liên quan.

const FILTERS: { key: string; label: string; match: (n: NotificationItem) => boolean }[] = [
  { key: 'all', label: 'Tất cả', match: () => true },
  { key: 'unread', label: 'Chưa đọc', match: (n) => !n.isRead },
  { key: 'interactions', label: 'Tương tác bài viết', match: (n) => n.type === 'like' || n.type === 'comment' },
  { key: 'friends', label: 'Bạn bè', match: (n) => n.type === 'friend_request' || n.type === 'friend_accept' },
];

interface NoNotificationsProps {
  isFiltered: boolean;
}

/** Màn hình khi không có thông báo nào để hiện (khác nhau tuỳ đang xem "Tất cả" hay một bộ lọc). */
const NoNotifications: React.FC<NoNotificationsProps> = ({ isFiltered }) =>
  isFiltered ? (
    <EmptyState icon={Sparkles} title="Không có thông báo phù hợp" description="Thử chọn bộ lọc khác để xem thêm." />
  ) : (
    <EmptyState icon={Sparkles} title="Chưa có thông báo nào" description="Khi có người tương tác với bạn, thông báo sẽ hiện ở đây." />
  );

const TYPE_ICONS: Record<NotificationItem['type'], string> = { like: '❤️', comment: '💬', friend_request: '👋', friend_accept: '🤝', system: '🔔' };

export const NotificationsPage: React.FC = () => {
  const { notifications, notificationsStatus, reloadNotifications, markAllNotificationsAsRead, hasMoreNotifications, loadMoreNotifications } = useSocial();
  const openNotification = useOpenNotification();
  const [filter, setFilter] = useState(FILTERS[0]);
  const unread = notifications.filter((n) => !n.isRead).length;
  const shown = notifications.filter(filter.match);

  return (
    <div className="page-narrow">
      <PageHeader icon={Bell} title="Thông báo" subtitle={unread > 0 ? `Bạn có ${unread} thông báo chưa đọc` : 'Tất cả thông báo đã được đọc'}>
        {unread > 0 && (
          <button onClick={markAllNotificationsAsRead} className="btn-secondary">
            Đánh dấu tất cả đã đọc
          </button>
        )}
      </PageHeader>

      <div className="card p-2 mb-5">
        <div className="flex gap-1 overflow-x-auto no-scrollbar scroll-fade-x">
          {FILTERS.map((f) => (
            <TabButton key={f.key} active={filter.key === f.key} onClick={() => setFilter(f)}>
              {f.label}
            </TabButton>
          ))}
        </div>
      </div>

      {notificationsStatus === 'loading' && <ListSkeleton />}
      {notificationsStatus === 'error' && <ErrorState title="Không tải được thông báo" onRetry={reloadNotifications} />}
      {notificationsStatus === 'ready' && shown.length === 0 && <NoNotifications isFiltered={filter.key !== 'all'} />}
      {notificationsStatus === 'ready' && shown.length > 0 && (
        <div className="card rounded-2xl overflow-hidden divide-y divide-slate-100">
          {shown.map((n) => (
            <button
              key={n.id}
              onClick={() => openNotification(n)}
              className={`w-full text-left p-3.5 sm:p-4 flex items-start gap-3.5 hover:bg-slate-50 ${n.isRead ? '' : 'bg-blue-50/40'}`}
            >
              <div className="relative shrink-0">
                <NotificationAvatar n={n} className="w-12 h-12 rounded-2xl" />
                <span className="absolute -bottom-1 -right-1 text-sm">{TYPE_ICONS[n.type]}</span>
              </div>
              <div className="flex-1 min-w-0 text-sm">
                <p className="text-slate-800 break-words">
                  <NotificationText n={n} />
                </p>
                <span className={`text-[11px] ${n.isRead ? 'text-slate-400' : 'text-blue-600 font-semibold'}`}>{timeAgo(n.createdAt)}</span>
              </div>
              {!n.isRead && <span aria-label="Chưa đọc" className="w-2.5 h-2.5 rounded-full bg-blue-600 mt-2 shrink-0" />}
            </button>
          ))}
        </div>
      )}

      {/* Bộ lọc chỉ lọc trong số đã tải: đang lọc mà chưa thấy gì vẫn phải bấm tải thêm được */}
      {hasMoreNotifications && notificationsStatus === 'ready' && (
        <button onClick={loadMoreNotifications} className="btn-secondary mx-auto mt-4 block">
          Xem thêm thông báo
        </button>
      )}
    </div>
  );
};
