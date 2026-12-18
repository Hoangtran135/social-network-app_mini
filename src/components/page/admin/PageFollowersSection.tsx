import React from 'react';
import { Link } from 'react-router-dom';
import { Users } from 'lucide-react';
import { Page, User } from '../../../types';
import { usePagedList } from '../../../hooks/usePagedList';
import { AdminSection, Avatar, ErrorState, LoadMoreButton } from '../../ui';

// Mục "Người theo dõi" của tab Quản trị: danh sách người theo dõi trang.

interface PageFollowersProps {
  page: Page;
}

export const PageFollowers: React.FC<PageFollowersProps> = ({ page }) => {
  const list = usePagedList<User>(`/pages/${page.id}/followers`, 'users', page.followersCount);

  return (
    <AdminSection icon={Users} title={`Người theo dõi (${page.followersCount})`}>
      {list.failed && <ErrorState title="Không tải được người theo dõi" onRetry={list.reload} />}
      {list.items?.length === 0 && <p className="text-sm text-slate-400">Chưa có ai theo dõi trang này.</p>}
      <ul className="grid sm:grid-cols-2 gap-1">
        {list.items?.map((u) => (
          <li key={u.id}>
            <Link to={`/profile/${u.id}`} className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50">
              <Avatar src={u.avatar} size="w-9 h-9" />
              <span className="text-sm font-semibold text-slate-800 truncate">{u.name}</span>
            </Link>
          </li>
        ))}
      </ul>
      {list.hasMore && (
        <LoadMoreButton loading={list.isLoadingMore} onClick={list.loadMore}>
          Xem thêm người theo dõi
        </LoadMoreButton>
      )}
    </AdminSection>
  );
};
