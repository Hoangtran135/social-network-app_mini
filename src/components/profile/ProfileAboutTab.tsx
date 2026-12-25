import React from 'react';
import { User } from '../../types';
import { GENDER_LABELS, RELATIONSHIP_LABELS, formatBirthday } from '../../utils/profileInfo';

/** Địa chỉ web người dùng nhập có thể thiếu "https://" → thêm vào để link mở đúng trang. */
function fullUrl(website: string) {
  if (/^https?:\/\//.test(website)) return website;
  return `https://${website}`;
}

interface ProfileAboutTabProps {
  user: User;
  isMe: boolean;
}

/** Tab "Giới thiệu": bảng đầy đủ các thông tin; mục nào trống thì ghi "Chưa cập nhật". */
export const ProfileAboutTab: React.FC<ProfileAboutTabProps> = ({ user, isMe }) => {
  const websiteLink = user.website && (
    <a href={fullUrl(user.website)} target="_blank" rel="noreferrer noopener" className="text-blue-600 hover:underline break-all">
      {user.website}
    </a>
  );
  const rows: { label: string; value: React.ReactNode }[] = [
    { label: 'Tiểu sử', value: user.bio },
    { label: 'Nơi làm việc', value: user.workplace },
    { label: 'Học vấn', value: user.education },
    { label: 'Nơi sống', value: user.location },
    { label: 'Sinh nhật', value: user.birthday && formatBirthday(user.birthday) },
    { label: 'Giới tính', value: user.gender && GENDER_LABELS[user.gender] },
    { label: 'Mối quan hệ', value: user.relationship && RELATIONSHIP_LABELS[user.relationship] },
    { label: 'Website', value: websiteLink },
    { label: 'Email', value: isMe ? user.email : undefined }, // email chỉ hiện với chính chủ
    { label: 'Tham gia', value: new Date(user.joinDate).toLocaleDateString('vi-VN') },
  ];

  return (
    <div className="card p-5 sm:p-6 max-w-3xl mx-auto space-y-4 text-sm">
      {rows.map(({ label, value }) => (
        <div key={label}>
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block mb-1">{label}</span>
          <div className="text-slate-800 break-words">{value || <span className="text-slate-400">Chưa cập nhật</span>}</div>
        </div>
      ))}
    </div>
  );
};
