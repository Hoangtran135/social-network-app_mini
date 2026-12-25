import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3 } from 'lucide-react';
import { api } from '../../../utils/api';
import { Group, GroupStats } from '../../../types';
import { AdminSection, Avatar, DayBars, ErrorState, MutedText, Skeleton } from '../../ui';

// Mục "Thống kê" của tab Quản trị nhóm: 4 ô số tổng, 3 biểu đồ cột 14 ngày (thành viên mới, bài viết, bình luận)
// và 5 người đăng bài nhiều nhất. Biểu đồ: components/ui/DayBars.tsx.

interface StatTileProps {
  label: string;
  value: number;
}

const StatTile: React.FC<StatTileProps> = ({ label, value }) => (
  <div className="rounded-xl bg-slate-50 px-3 py-2.5">
    <p className="text-[11px] font-semibold text-slate-500">{label}</p>
    <p className="text-xl font-bold text-slate-900 tabular-nums">{value}</p>
  </div>
);

interface GroupStatsSectionProps {
  group: Group;
}

export const GroupStatsSection: React.FC<GroupStatsSectionProps> = ({ group }) => {
  const [stats, setStats] = useState<GroupStats | null>(null);
  const [failed, setFailed] = useState(false);

  const load = async () => {
    setFailed(false);
    try {
      setStats(await api.get<GroupStats>(`/groups/${group.id}/stats`));
    } catch {
      setFailed(true);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi nhóm
  }, [group.id]);

  return (
    <AdminSection id="group-stats" icon={BarChart3} title="Thống kê 14 ngày qua">
      {failed && <ErrorState title="Không tải được thống kê" onRetry={load} />}
      {!failed && !stats && <Skeleton className="h-40 rounded-xl" />}
      {stats && (
        <div className="space-y-5">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <StatTile label="Thành viên" value={stats.totals.members} />
            <StatTile label="Thành viên mới" value={stats.totals.newMembers} />
            <StatTile label="Bài viết mới" value={stats.totals.posts} />
            <StatTile label="Bình luận mới" value={stats.totals.comments} />
          </div>
          <div className="grid sm:grid-cols-3 gap-5">
            <DayBars title="Thành viên mới" days={stats.newMembersByDay} />
            <DayBars title="Bài viết" days={stats.postsByDay} />
            <DayBars title="Bình luận" days={stats.commentsByDay} />
          </div>
          <div>
            <h4 className="text-xs font-semibold text-slate-700 mb-2">Đóng góp nhiều nhất</h4>
            {stats.topContributors.length === 0 && <MutedText>Chưa có ai đăng bài trong 14 ngày qua.</MutedText>}
            <ol className="space-y-2">
              {stats.topContributors.map(({ user, posts }, index) => (
                <li key={user.id} className="flex items-center gap-3">
                  <span className="w-4 text-xs font-bold text-slate-400 tabular-nums">{index + 1}</span>
                  <Link to={`/profile/${user.id}`}>
                    <Avatar src={user.avatar} size="w-8 h-8" />
                  </Link>
                  <Link to={`/profile/${user.id}`} className="flex-1 min-w-0 text-sm font-semibold text-slate-900 truncate hover:text-blue-600">
                    {user.name}
                  </Link>
                  <span className="text-xs text-slate-500 tabular-nums">{posts} bài</span>
                </li>
              ))}
            </ol>
          </div>
        </div>
      )}
    </AdminSection>
  );
};
