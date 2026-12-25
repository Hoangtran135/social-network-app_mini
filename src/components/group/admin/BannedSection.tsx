import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Ban } from 'lucide-react';
import { api } from '../../../utils/api';
import { Group, User } from '../../../types';
import { useManageAction } from '../../../hooks/useManageAction';
import { AdminSection, Avatar, ErrorState, MutedText } from '../../ui';

// Mục "Người bị cấm" của tab Quản trị nhóm: danh sách người bị cấm, nút Bỏ cấm (người đó lại xin vào được).

interface BannedSectionProps {
  group: Group;
}

export const BannedSection: React.FC<BannedSectionProps> = ({ group }) => {
  const [users, setUsers] = useState<User[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = async () => {
    try {
      const data = await api.get<{ users: User[] }>(`/groups/${group.id}/bans`);
      setUsers(data.users);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  };

  // Số thành viên đổi (vừa cấm ai đó ở tab Thành viên) thì tải lại
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- hàm load được tạo mới mỗi lần render
  }, [group.id, group.membersCount]);

  const { act, busy } = useManageAction(load);

  return (
    <AdminSection id="group-bans" icon={Ban} title="Người bị cấm">
      {failed && <ErrorState title="Không tải được danh sách người bị cấm" onRetry={load} />}
      {users?.length === 0 && <MutedText>Chưa cấm ai. Bạn có thể cấm thành viên ở tab Thành viên.</MutedText>}
      <ul className="divide-y divide-slate-100">
        {users?.map((user) => (
          <li key={user.id} className="py-3 flex items-center gap-3">
            <Link to={`/profile/${user.id}`}>
              <Avatar src={user.avatar} size="w-10 h-10" />
            </Link>
            <Link to={`/profile/${user.id}`} className="flex-1 min-w-0 text-sm font-semibold text-slate-900 truncate hover:text-blue-600">
              {user.name}
            </Link>
            <button
              disabled={busy}
              onClick={() => act(() => api.delete(`/groups/${group.id}/bans/${user.id}`), `Đã bỏ cấm ${user.name}.`)}
              className="btn-secondary btn-sm"
            >
              Bỏ cấm
            </button>
          </li>
        ))}
      </ul>
    </AdminSection>
  );
};
