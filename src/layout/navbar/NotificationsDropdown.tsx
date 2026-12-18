import React from 'react';
import { Link } from 'react-router-dom';
import { useSocial } from '../../context/SocialContext';
import { useOpenNotification } from '../../hooks/useOpenNotification';
import { NotificationAvatar, NotificationText } from '../../components/common/NotificationParts';
import { timeAgo } from '../../utils/format';
import { DROPDOWN } from '../dropdown';

const SHOWN_COUNT = 5;

interface NotificationsDropdownProps {
  onClose: () => void;
}

/** Menu thông báo trên Navbar: 5 thông báo mới nhất (chưa đọc có nền xanh nhạt và chấm xanh), link "Xem tất cả". */
export const NotificationsDropdown: React.FC<NotificationsDropdownProps> = ({ onClose }) => {
  const { notifications } = useSocial();
  const openNotification = useOpenNotification();

  return (
    <div className={`${DROPDOWN} sm:w-96 py-0`}>
      <div className="px-4 py-3 border-b border-slate-100 flex items-center justify-between sticky top-0 bg-white">
        <h3 className="section-title">Thông báo</h3>
        <Link to="/notifications" onClick={onClose} className="text-xs text-blue-600 hover:underline font-semibold">
          Xem tất cả
        </Link>
      </div>
      {notifications.length === 0 && <p className="p-6 text-center text-slate-400 text-sm">Không có thông báo mới</p>}
      {notifications.slice(0, SHOWN_COUNT).map((notification) => (
        <button
          key={notification.id}
          onClick={() => {
            onClose();
            openNotification(notification);
          }}
          className={`w-full text-left px-4 py-3 flex items-start gap-3 hover:bg-slate-50 text-xs ${notification.isRead ? '' : 'bg-blue-50/50'}`}
        >
          <NotificationAvatar n={notification} className="w-10 h-10 rounded-full shrink-0" />
          <div className="flex-1 min-w-0">
            <p className="text-slate-800 break-words">
              <NotificationText n={notification} />
            </p>
            <span className={`text-[11px] ${notification.isRead ? 'text-slate-400' : 'text-blue-600 font-semibold'}`}>
              {timeAgo(notification.createdAt)}
            </span>
          </div>
          {!notification.isRead && <span className="w-2.5 h-2.5 rounded-full bg-blue-600 mt-1.5 shrink-0" />}
        </button>
      ))}
    </div>
  );
};
