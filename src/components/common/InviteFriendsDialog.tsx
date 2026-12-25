import React, { useState } from 'react';
import { Check, Search } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { api } from '../../utils/api';
import { errorText } from '../../utils/errorText';
import { Avatar, DialogShell } from '../ui';

interface InviteFriendsDialogProps {
  label: string; // tên hộp thoại cho trình đọc màn hình, vd "Mời bạn bè vào nhóm"
  title: string;
  path: string; // API nhận { userIds } và trả { invitedCount }, vd `/groups/${id}/invites`
  onClose: () => void;
}

/**
 * Hộp thoại mời bạn bè (vào nhóm, theo dõi trang): tìm theo tên, tích chọn nhiều người rồi bấm Gửi lời mời.
 * Người không cần mời (đã tham gia / đã theo dõi / vừa được mời...) thì server tự bỏ qua, ở đây chỉ báo số người mời được.
 */
export const InviteFriendsDialog: React.FC<InviteFriendsDialogProps> = ({ label, title, path, onClose }) => {
  const { friends, showToast } = useSocial();
  const [query, setQuery] = useState('');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [sending, setSending] = useState(false);

  const text = query.trim().toLowerCase();
  const shown = friends.filter((friend) => !text || friend.name.toLowerCase().includes(text));

  const toggle = (id: string) => {
    if (selectedIds.includes(id)) setSelectedIds(selectedIds.filter((selected) => selected !== id));
    else setSelectedIds([...selectedIds, id]);
  };

  const send = async () => {
    setSending(true);
    try {
      const { invitedCount } = await api.post<{ invitedCount: number }>(path, { userIds: selectedIds });
      if (invitedCount > 0) showToast(`Đã gửi lời mời tới ${invitedCount} người.`, 'success');
      else showToast('Những người này không cần mời nữa (đã tham gia, đã theo dõi hoặc vừa được mời).', 'info');
      onClose();
    } catch (err) {
      showToast(errorText(err, 'Không gửi được lời mời.'), 'error');
      setSending(false);
    }
  };

  return (
    <DialogShell label={label} title={title} onClose={onClose} scroll>
      <div className="relative mb-3">
        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Tìm bạn bè theo tên"
          aria-label="Tìm bạn bè theo tên"
          className="w-full pl-9 pr-3 py-2 text-sm bg-slate-100 rounded-full focus:outline-none focus:ring-2 focus:ring-blue-500"
        />
      </div>
      <ul className="flex-1 overflow-y-auto -mx-2 min-h-0">
        {friends.length === 0 && <li className="p-6 text-center text-sm text-slate-400">Bạn chưa có bạn bè nào để mời.</li>}
        {friends.length > 0 && shown.length === 0 && <li className="p-6 text-center text-sm text-slate-400">Không tìm thấy bạn nào.</li>}
        {shown.map((friend) => {
          const selected = selectedIds.includes(friend.id);
          return (
            <li key={friend.id}>
              <button
                onClick={() => toggle(friend.id)}
                aria-pressed={selected}
                className="w-full px-2 py-2 flex items-center gap-3 rounded-xl hover:bg-slate-50 text-left"
              >
                <Avatar src={friend.avatar} size="w-9 h-9" />
                <span className="flex-1 min-w-0 text-sm font-semibold text-slate-800 truncate">{friend.name}</span>
                <span
                  className={`size-5 rounded-full border flex items-center justify-center ${selected ? 'bg-blue-600 border-blue-600 text-white' : 'border-slate-300'}`}
                >
                  {selected && <Check className="w-3.5 h-3.5" />}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      <button onClick={send} disabled={selectedIds.length === 0 || sending} className="btn-primary w-full mt-3">
        {selectedIds.length > 0 ? `Gửi lời mời (${selectedIds.length})` : 'Gửi lời mời'}
      </button>
    </DialogShell>
  );
};
