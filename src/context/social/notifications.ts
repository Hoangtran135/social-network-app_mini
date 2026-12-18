import { NotificationItem } from '../../types';
import { api } from '../../utils/api';
import { SocialStore } from './store';

// PHẦN THÔNG BÁO: tải theo trang, đánh dấu đã đọc (một cái / tất cả). Thông báo mới đến qua realtime (realtime/accountEvents.ts).

const NOTIFS_PAGE = 30;

/** Tải trang thông báo đầu tiên (cũng dùng cho nút "Thử lại"). */
export function loadFirstNotifications({ setNotificationsStatus, setNotifications, setHasMoreNotifications }: SocialStore) {
  setNotificationsStatus('loading');
  return api
    .get<{ notifications: NotificationItem[] }>(`/notifications?limit=${NOTIFS_PAGE}`)
    .then((d) => {
      setNotifications(d.notifications);
      setHasMoreNotifications(d.notifications.length === NOTIFS_PAGE);
      setNotificationsStatus('ready');
    })
    .catch(() => setNotificationsStatus('error'));
}

export function notificationsPart(store: SocialStore) {
  const { notifications, setNotifications, setHasMoreNotifications } = store;

  return {
    notifications,
    notificationsStatus: store.notificationsStatus,
    reloadNotifications: () => loadFirstNotifications(store),
    hasMoreNotifications: store.hasMoreNotifications,

    loadMoreNotifications: async () => {
      const d = await api.get<{ notifications: NotificationItem[] }>(`/notifications?limit=${NOTIFS_PAGE}&skip=${notifications.length}`).catch(() => null);
      if (!d) return;
      setNotifications((list) => [...list, ...d.notifications.filter((n) => !list.some((x) => x.id === n.id))]); // bấm đúp "Xem thêm" cũng không bị trùng
      setHasMoreNotifications(d.notifications.length === NOTIFS_PAGE);
    },

    /** Cập nhật giao diện ngay (không chờ server) cho mượt, rồi mới gọi API. */
    markNotificationAsRead: (id: string) => {
      setNotifications((list) => list.map((n) => (n.id === id ? { ...n, isRead: true } : n)));
      api.patch(`/notifications/${id}/read`).catch(() => {});
    },

    markAllNotificationsAsRead: () => {
      setNotifications((list) => list.map((n) => ({ ...n, isRead: true })));
      api.patch('/notifications/read-all').catch(() => {});
    },
  };
}
