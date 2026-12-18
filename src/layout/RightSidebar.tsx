import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { TrendingUp, UserPlus } from 'lucide-react';
import { api } from '../utils/api';
import { Trending, User } from '../types';
import { topicById } from '../utils/topics';
import { useSocial } from '../context/SocialContext';
import { useChatWindows } from '../context/ChatWindowsContext';
import { Avatar } from '../components/ui';
import { TodayBirthdays } from '../components/common/TodayBirthdays';

// Sidebar bên phải của bảng tin (màn hình rất lớn): sinh nhật hôm nay, 2 lời mời kết bạn mới nhất, chủ đề đang thịnh hành
// và danh sách bạn bè để nhắn tin nhanh.
// Người đang online được xếp lên đầu danh sách.
// Các phần nằm thẳng trên nền trang (không đóng khung), ngăn cách bằng đường kẻ mảnh.

/** Tiêu đề một phần của cột phải. */
const SECTION_TITLE = 'text-[15px] font-semibold text-slate-500 flex items-center gap-2';
/** Mỗi phần (trừ phần đầu) có đường kẻ phía trên. */
const SECTION = 'pt-4 first:pt-0 border-t first:border-t-0 border-slate-200';

export const RightSidebar: React.FC = () => {
  const { friends, friendRequests, acceptFriendRequest, rejectFriendRequest, getOrCreateConversation } = useSocial();
  const { openChat } = useChatWindows();
  const [trending, setTrending] = useState<Trending | null>(null);
  useEffect(() => {
    const loadTrending = async () => {
      try {
        const data = await api.get<Trending>('/trending');
        setTrending(data);
      } catch {
        setTrending(null);
      }
    };
    loadTrending();
  }, []);
  const hasTrending = !!trending && (trending.topics.length > 0 || trending.hashtags.length > 0);
  const sortedFriends = [...friends].sort((a, b) => Number(!!b.isOnline) - Number(!!a.isOnline));
  /** Mở cửa sổ chat với một người bạn (tạo cuộc trò chuyện nếu chưa có). */
  const chatWith = async (user: User) => openChat(await getOrCreateConversation(user));

  return (
    <aside className="sticky top-20 space-y-4 max-h-[calc(100vh-6rem)] overflow-y-auto pr-1" aria-label="Bạn bè và lời mời">
      <TodayBirthdays friends={friends} onWish={chatWith} />

      {friendRequests.length > 0 && (
        <section className={SECTION} aria-label="Lời mời kết bạn">
          <div className="flex items-center justify-between mb-2">
            <h4 className={SECTION_TITLE}>
              <UserPlus className="w-4 h-4 text-blue-600" /> Lời mời kết bạn
            </h4>
            <Link to="/friends" className="text-xs text-blue-600 hover:underline font-semibold">
              Xem tất cả ({friendRequests.length})
            </Link>
          </div>
          {friendRequests.slice(0, 2).map((req) => (
            <div key={req.id} className="p-2.5 rounded-xl bg-white shadow-sm mb-2 last:mb-0">
              <Link to={`/profile/${req.sender.id}`} className="flex items-center gap-2.5">
                <Avatar src={req.sender.avatar} />
                <div className="min-w-0">
                  <div className="font-semibold text-sm text-slate-800 truncate">{req.sender.name}</div>
                  <div className="text-[11px] text-slate-500 truncate">@{req.sender.username}</div>
                </div>
              </Link>
              <div className="flex gap-1.5 mt-2">
                <button onClick={() => acceptFriendRequest(req.id)} className="btn-primary btn-sm flex-1">
                  Xác nhận
                </button>
                <button onClick={() => rejectFriendRequest(req.id)} className="btn-secondary btn-sm flex-1">
                  Xoá
                </button>
              </div>
            </div>
          ))}
        </section>
      )}

      {hasTrending && (
        <section className={SECTION} aria-label="Đang thịnh hành">
          <h4 className={`${SECTION_TITLE} mb-2`}>
            <TrendingUp className="w-4 h-4 text-rose-500" /> Đang thịnh hành
          </h4>
          <ul className="space-y-1">
            {trending.topics.slice(0, 4).map((t) => (
              <li key={t.id}>
                <Link
                  to={`/search?q=${encodeURIComponent(t.label)}`}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-200/70 text-sm"
                >
                  <span className="font-semibold text-slate-800">
                    {topicById(t.id)?.emoji} {t.label}
                  </span>
                  <span className="text-[11px] text-slate-500">{t.count} bài</span>
                </Link>
              </li>
            ))}
            {trending.hashtags.slice(0, 4).map((h) => (
              <li key={h.tag}>
                <Link
                  to={`/hashtag/${encodeURIComponent(h.tag)}`}
                  className="flex items-center justify-between gap-2 px-2 py-1.5 rounded-lg hover:bg-slate-200/70 text-sm"
                >
                  <span className="font-semibold text-blue-600">#{h.tag}</span>
                  <span className="text-[11px] text-slate-500">{h.count} bài</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className={SECTION} aria-label="Người liên hệ">
        <h4 className={`${SECTION_TITLE} mb-2`}>Người liên hệ ({friends.length})</h4>
        {friends.length === 0 && (
          <p className="py-4 text-center text-xs text-slate-500">
            Chưa có người liên hệ nào.{' '}
            <Link to="/friends" className="text-blue-600 font-semibold hover:underline">
              Tìm bạn bè
            </Link>
          </p>
        )}
        {/* Không tạo khung cuộn riêng (dễ bị cắt ngang giữa một người): cả cột phải cuộn chung */}
        <div className="-mx-1 px-1">
          {sortedFriends.map((user) => (
            <button
              key={user.id}
              onClick={() => chatWith(user)}
              className="w-full flex items-center gap-3 px-2 py-1.5 rounded-xl hover:bg-slate-200/70 text-left"
            >
              <Avatar src={user.avatar} size="size-9" online={user.isOnline} />
              <div className="min-w-0">
                <div className="text-sm font-medium text-slate-800 truncate">{user.name}</div>
                <div className={`text-[11px] ${user.isOnline ? 'text-emerald-700' : 'text-slate-500'}`}>{user.isOnline ? 'Đang hoạt động' : 'Ngoại tuyến'}</div>
              </div>
            </button>
          ))}
        </div>
      </section>
    </aside>
  );
};
