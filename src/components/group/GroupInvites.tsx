import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Mail } from 'lucide-react';
import { GroupInvite } from '../../types';
import { api } from '../../utils/api';
import { timeAgo } from '../../utils/format';
import { useManageAction } from '../../hooks/useManageAction';
import { SquareAvatar } from '../ui';

interface GroupInvitesProps {
  onJoined: () => void; // vừa vào một nhóm → trang tải lại danh sách "Nhóm của tôi"
}

/** Mục "Lời mời vào nhóm" ở đầu trang Nhóm: ai mời mình vào nhóm nào, nút Tham gia / Từ chối. Không có lời mời thì ẩn. */
export const GroupInvites: React.FC<GroupInvitesProps> = ({ onJoined }) => {
  const [invites, setInvites] = useState<GroupInvite[]>([]);

  const load = async () => {
    try {
      const data = await api.get<{ invites: GroupInvite[] }>('/groups/invites');
      setInvites(data.invites);
    } catch {
      setInvites([]); // lỗi thì ẩn mục này, phần còn lại của trang vẫn dùng được
    }
  };

  useEffect(() => {
    load();
  }, []);

  const { act, busy } = useManageAction(load);

  if (invites.length === 0) return null;

  const accept = async (invite: GroupInvite) => {
    const ok = await act(() => api.post(`/groups/${invite.group.id}/invites/accept`), `Bạn đã tham gia nhóm ${invite.group.name}.`);
    if (ok) onJoined();
  };

  return (
    <section aria-label="Lời mời vào nhóm" className="card p-4 mb-6">
      <h2 className="section-title flex items-center gap-2 mb-3">
        <Mail className="w-4 h-4 text-slate-400" /> Lời mời vào nhóm ({invites.length})
      </h2>
      <ul className="divide-y divide-slate-100">
        {invites.map((invite) => (
          <li key={invite.group.id} className="py-3 flex flex-wrap items-center gap-3">
            <Link to={`/groups/${invite.group.id}`} className="shrink-0">
              <SquareAvatar item={invite.group} size="size-12" />
            </Link>
            <div className="min-w-0 flex-1">
              <Link to={`/groups/${invite.group.id}`} className="block text-sm font-semibold text-slate-900 truncate hover:text-blue-600">
                {invite.group.name}
              </Link>
              <p className="text-xs text-slate-500 truncate">
                {invite.invitedBy ? `${invite.invitedBy.name} đã mời bạn` : 'Bạn được mời'} · {timeAgo(invite.invitedAt)} ·{' '}
                {invite.group.membersCount} thành viên
              </p>
            </div>
            <div className="flex gap-2">
              <button disabled={busy} onClick={() => accept(invite)} className="btn-primary btn-sm">
                Tham gia
              </button>
              <button
                disabled={busy}
                onClick={() => act(() => api.delete(`/groups/${invite.group.id}/invites`), 'Đã từ chối lời mời.')}
                className="btn-secondary btn-sm"
              >
                Từ chối
              </button>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
};
