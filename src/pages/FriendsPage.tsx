import React, { useState } from 'react';
import { Clock, Search, Sparkles, UserCheck, Users } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { useSocial } from '../context/SocialContext';
import { CountBadge, ErrorState, ListSkeleton, PageHeader, TabButton } from '../components/ui';
import { useFriendSuggestions } from '../components/friends/useFriendSuggestions';
import { FriendsListTab } from '../components/friends/FriendsListTab';
import { FriendRequestsTab } from '../components/friends/FriendRequestsTab';
import { SuggestionsTab } from '../components/friends/SuggestionsTab';

// Trang bạn bè (/friends) có 3 tab (các phần nằm trong thư mục components/friends/):
// - Bạn bè: tìm theo tên, nhắn tin, huỷ kết bạn
// - Lời mời: lời mời gửi đến mình (chấp nhận / từ chối) và lời mời mình đã gửi (huỷ)
// - Gợi ý: những người chưa có quan hệ gì với mình, bấm để gửi lời mời

type Tab = 'friends' | 'requests' | 'suggestions';

export const FriendsPage: React.FC = () => {
  const { friendsStatus, reloadFriends, friends, friendRequests } = useSocial();
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab'); // vd /friends?tab=suggestions (nút "Xem tất cả" ở bảng tin)
  const [tab, setTab] = useState<Tab>(initialTab === 'requests' || initialTab === 'suggestions' ? initialTab : 'friends');
  const [search, setSearch] = useState('');
  const suggestions = useFriendSuggestions();

  return (
    <div className="page-wide">
      <PageHeader icon={Users} title="Bạn bè" subtitle={`${friends.length} bạn bè · ${friendRequests.length} lời mời`} />

      <div className="card p-2 mb-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="flex gap-1 overflow-x-auto no-scrollbar scroll-fade-x">
          <TabButton icon={UserCheck} active={tab === 'friends'} onClick={() => setTab('friends')}>
            Bạn bè ({friends.length})
          </TabButton>
          <TabButton icon={Clock} active={tab === 'requests'} onClick={() => setTab('requests')}>
            Lời mời
            <CountBadge count={friendRequests.length} />
          </TabButton>
          <TabButton icon={Sparkles} active={tab === 'suggestions'} onClick={() => setTab('suggestions')}>
            Gợi ý ({suggestions.users.length})
          </TabButton>
        </div>
        {tab === 'friends' && (
          <div className="relative sm:w-64">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm bạn bè..."
              aria-label="Tìm bạn bè"
              className="input pl-9 py-2"
            />
          </div>
        )}
      </div>

      {friendsStatus === 'loading' && <ListSkeleton count={4} />}
      {friendsStatus === 'error' && <ErrorState title="Không tải được danh sách bạn bè" onRetry={reloadFriends} />}

      {friendsStatus === 'ready' && tab === 'friends' && (
        <FriendsListTab search={search} onShowSuggestions={() => setTab('suggestions')} />
      )}
      {friendsStatus === 'ready' && tab === 'requests' && <FriendRequestsTab />}
      {/* Gợi ý tải riêng nên không cần chờ danh sách bạn bè */}
      {tab === 'suggestions' && <SuggestionsTab suggestions={suggestions} />}
    </div>
  );
};
