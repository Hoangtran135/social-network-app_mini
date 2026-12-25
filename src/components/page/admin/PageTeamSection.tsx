import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { UserPlus } from 'lucide-react';
import { api } from '../../../utils/api';
import { Page, PageRole, User } from '../../../types';
import { useConfirm } from '../../../context/ConfirmDialogContext';
import { useAuth } from '../../../context/AuthContext';
import { useManageAction } from '../../../hooks/useManageAction';
import { AdminSection, Avatar } from '../../ui';
import { PAGE_ROLE_LABELS } from '../pageUi';

// Mục "Vai trò trên trang" của tab Quản trị: danh sách đội quản lý kèm vai trò.
// Chủ trang giao vai trò cho người mới (tìm theo tên), đổi vai trò, gỡ vai trò; người có vai trò tự rời được.

/** Các vai trò chủ trang giao được (chủ trang chỉ có một). */
const ASSIGNABLE_ROLES: Exclude<PageRole, 'owner'>[] = ['admin', 'editor', 'moderator'];

/** Mô tả ngắn quyền của từng vai trò, hiện dưới ô chọn vai trò. */
const ROLE_HINTS: Record<Exclude<PageRole, 'owner'>, string> = {
  admin: 'Toàn quyền: sửa trang, giao vai trò, đăng bài, xem thống kê.',
  editor: 'Đăng, hẹn giờ và xoá bài; tạo sự kiện; trả lời tin nhắn; xem thống kê.',
  moderator: 'Xoá bình luận trên bài của trang, trả lời tin nhắn, xem thống kê.',
};

interface PageTeamProps {
  page: Page;
  reload: () => void;
}

export const PageTeam: React.FC<PageTeamProps> = ({ page, reload }) => {
  const { currentUser } = useAuth();
  const confirm = useConfirm();
  const { act, busy } = useManageAction(reload);
  const isOwner = page.myRole === 'owner';
  const team = page.team || [];
  const teamIds = new Set(team.map((member) => member.user.id));
  const [query, setQuery] = useState('');
  const [newRole, setNewRole] = useState<Exclude<PageRole, 'owner'>>('admin');
  const [results, setResults] = useState<User[] | null>(null);

  // Tìm người để giao vai trò (gõ xong 250ms mới gọi server)
  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setResults(null);
      return;
    }
    let stale = false;
    const search = async () => {
      try {
        const data = await api.get<{ users: User[] }>(`/users?q=${encodeURIComponent(q)}&limit=8`);
        if (!stale) setResults(data.users);
      } catch {
        if (!stale) setResults([]);
      }
    };
    const timer = setTimeout(search, 250);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [query]);

  const assign = async (user: User, role: PageRole) => {
    const done = `Đã giao vai trò ${PAGE_ROLE_LABELS[role].toLowerCase()} cho ${user.name}.`;
    return act(() => api.post(`/pages/${page.id}/admins`, { userId: user.id, role }), done);
  };

  const remove = async (user: User, role: PageRole) => {
    const me = user.id === currentUser?.id;
    const roleName = PAGE_ROLE_LABELS[role].toLowerCase();
    const question = me ? `Rời vai trò ${roleName} của trang này?` : `Gỡ vai trò ${roleName} của ${user.name}?`;
    if (!(await confirm(question))) return;
    const done = me ? `Bạn đã rời vai trò ${roleName}.` : `Đã gỡ vai trò ${roleName} của ${user.name}.`;
    act(() => api.delete(`/pages/${page.id}/admins/${user.id}`), done);
  };

  const addNew = async (user: User) => {
    if (await assign(user, newRole)) setQuery('');
  };

  return (
    <AdminSection icon={UserPlus} title="Vai trò trên trang">
      <ul className="divide-y divide-slate-100" aria-label="Đội quản lý trang">
        {team.map(({ user, role }) => {
          const me = user.id === currentUser?.id;
          const canChangeRole = isOwner && role !== 'owner';
          return (
            <li key={user.id} className="py-2.5 flex flex-wrap items-center gap-3">
              <Link to={`/profile/${user.id}`}>
                <Avatar src={user.avatar} size="w-10 h-10" />
              </Link>
              <div className="min-w-0 flex-1">
                <Link to={`/profile/${user.id}`} className="block text-sm font-semibold text-slate-900 truncate hover:text-blue-600">
                  {user.name}
                  {me && <span className="font-normal text-slate-400"> (bạn)</span>}
                </Link>
                {!canChangeRole && <span className="text-xs text-slate-500">{PAGE_ROLE_LABELS[role]}</span>}
              </div>
              {canChangeRole && (
                <select
                  value={role}
                  disabled={busy}
                  onChange={(e) => assign(user, e.target.value as PageRole)}
                  aria-label={`Vai trò của ${user.name}`}
                  className="input !w-auto !py-1.5 text-sm"
                >
                  {ASSIGNABLE_ROLES.map((option) => (
                    <option key={option} value={option}>
                      {PAGE_ROLE_LABELS[option]}
                    </option>
                  ))}
                </select>
              )}
              {role !== 'owner' && (isOwner || me) && (
                <button disabled={busy} onClick={() => remove(user, role)} className="btn-secondary btn-sm">
                  {me ? 'Rời vai trò' : 'Gỡ vai trò'}
                </button>
              )}
            </li>
          );
        })}
      </ul>

      {isOwner && (
        <div className="mt-4 pt-4 border-t border-slate-100">
          <div className="grid sm:grid-cols-[1fr_auto] gap-2">
            <div>
              <label htmlFor="page-add-member" className="field-label block mb-1.5">
                Thêm người quản lý
              </label>
              <input
                id="page-add-member"
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Tìm theo tên hoặc @username..."
                className="input"
              />
            </div>
            <div>
              <label htmlFor="page-new-role" className="field-label block mb-1.5">
                Vai trò
              </label>
              <select
                id="page-new-role"
                value={newRole}
                onChange={(e) => setNewRole(e.target.value as Exclude<PageRole, 'owner'>)}
                className="input"
              >
                {ASSIGNABLE_ROLES.map((option) => (
                  <option key={option} value={option}>
                    {PAGE_ROLE_LABELS[option]}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <p className="mt-1.5 text-xs text-slate-500">{ROLE_HINTS[newRole]}</p>
          {results?.length === 0 && <p className="mt-2 text-sm text-slate-400">Không tìm thấy người dùng nào.</p>}
          <ul className="mt-2 space-y-1">
            {results
              ?.filter((user) => !teamIds.has(user.id))
              .map((user) => (
                <li key={user.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-slate-50">
                  <Avatar src={user.avatar} size="w-9 h-9" />
                  <div className="min-w-0 flex-1">
                    <div className="text-sm font-semibold text-slate-800 truncate">{user.name}</div>
                    <div className="text-xs text-slate-400 truncate">@{user.username}</div>
                  </div>
                  <button disabled={busy} onClick={() => addNew(user)} className="btn-primary btn-sm">
                    Thêm
                  </button>
                </li>
              ))}
          </ul>
        </div>
      )}
    </AdminSection>
  );
};
