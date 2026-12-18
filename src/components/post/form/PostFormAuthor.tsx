import React from 'react';
import { useAuth } from '../../../context/AuthContext';
import { Privacy, User } from '../../../types';
import { feelingText } from '../../../utils/format';

interface PostFormAuthorProps {
  feeling: string;
  taggedUsers: User[];
  location: string;
  audience: string; // chữ "ai xem được" cố định (bài Trang / nhóm); rỗng = cho chọn quyền riêng tư
  privacy: Privacy;
  onChangePrivacy: (privacy: Privacy) => void;
}

/** Dòng người đăng trong hộp thoại: "Tên đang cảm thấy ... cùng với A, B tại X" và ô chọn quyền riêng tư. */
export const PostFormAuthor: React.FC<PostFormAuthorProps> = (props) => {
  const { feeling, taggedUsers, location, audience, privacy, onChangePrivacy } = props;
  const { currentUser } = useAuth();
  const place = location.trim();
  return (
    <div className="flex items-center gap-3">
      <img src={currentUser?.avatar} alt="" className="w-11 h-11 rounded-full object-cover shrink-0" />
      <div className="min-w-0">
        <div className="font-semibold text-sm text-slate-800 break-words">
          {currentUser?.name}
          {feeling && <span className="font-normal text-slate-500 text-xs"> {feelingText(feeling)}</span>}
          {taggedUsers.length > 0 && (
            <span className="font-normal text-slate-500 text-xs">
              {' '}
              cùng với {taggedUsers.map((user) => user.name).join(', ')}
            </span>
          )}
          {place && <span className="font-normal text-slate-500 text-xs"> tại {place}</span>}
        </div>
        {audience ? (
          <span className="inline-block mt-1 text-[11px] font-semibold text-slate-600 bg-slate-100 rounded-lg px-2 py-0.5">
            {audience}
          </span>
        ) : (
          <select
            value={privacy}
            onChange={(e) => onChangePrivacy(e.target.value as Privacy)}
            aria-label="Quyền riêng tư"
            className="mt-1 text-[11px] font-semibold text-slate-600 bg-slate-100 rounded-lg px-2 py-0.5"
          >
            <option value="public">🌐 Công khai</option>
            <option value="friends">👥 Bạn bè</option>
            <option value="only_me">🔒 Chỉ mình tôi</option>
          </select>
        )}
      </div>
    </div>
  );
};
