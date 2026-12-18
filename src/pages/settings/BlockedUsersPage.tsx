import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ShieldOff, ArrowLeft, UserX } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { useManageAction } from '../../hooks/useManageAction';
import { User } from '../../types';
import { api } from '../../utils/api';
import { PageHeader, EmptyState, ErrorState, PageLoading } from '../../components/ui';

// Trang danh sách chặn (/settings/blocked): xem những người mình đã chặn và bỏ chặn.
// Khi chặn nhau, hai bên không xem được trang cá nhân, bài viết, không kết bạn hay nhắn tin được.

export const BlockedUsersPage: React.FC = () => {
  const { unblockUser } = useAuth();
  const confirm = useConfirm();
  const { act, busy } = useManageAction();
  const [users, setUsers] = useState<User[] | null>(null); // null = đang tải
  const [failed, setFailed] = useState(false);

  const load = async () => {
    setFailed(false);
    try {
      const data = await api.get<{ users: User[] }>('/users/me/blocked');
      setUsers(data.users);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    load();
     
  }, []);

  const unblock = async (user: User) => {
    if (!(await confirm(`Bỏ chặn ${user.name}?`))) return;
    const ok = await act(() => unblockUser(user.id), `Đã bỏ chặn ${user.name}.`);
    if (ok) setUsers((list) => list!.filter((u) => u.id !== user.id));
  };

  let subtitle = 'Đang tải...';
  if (failed) subtitle = 'Không tải được danh sách';
  else if (users) subtitle = `Bạn đang chặn ${users.length} người dùng`;

  return (
    <div className="page-narrow">
      <PageHeader
        icon={ShieldOff}
        iconColor="bg-rose-50 text-rose-600"
        title="Danh sách chặn"
        subtitle={subtitle}
        before={
          <Link to="/settings" title="Quay lại Cài đặt" aria-label="Quay lại Cài đặt" className="p-2 rounded-xl hover:bg-slate-100 text-slate-500">
            <ArrowLeft className="w-5 h-5" />
          </Link>
        }
      />
      {failed && <ErrorState title="Không tải được danh sách chặn" onRetry={load} />}
      {users === null && !failed && <PageLoading />}
      {users?.length === 0 && (
        <EmptyState
          icon={UserX}
          title="Bạn chưa chặn ai"
          description="Người bị chặn sẽ không xem được trang cá nhân hay nhắn tin cho bạn."
        />
      )}
      {!!users?.length && (
        <div className="card rounded-2xl p-4 divide-y divide-slate-100">
          {users.map((user) => (
            <div key={user.id} className="flex items-center gap-3 py-3">
              <img src={user.avatar} alt="" className="w-12 h-12 rounded-full object-cover grayscale shrink-0" />
              <div className="flex-1 min-w-0 text-sm">
                <b className="text-slate-800 block truncate">{user.name}</b>
                <div className="text-xs text-slate-400 truncate">@{user.username}</div>
              </div>
              <button onClick={() => unblock(user)} disabled={busy} className="btn-secondary">
                Bỏ chặn
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
