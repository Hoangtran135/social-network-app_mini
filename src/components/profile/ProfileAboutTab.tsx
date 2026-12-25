import React from 'react';
import { Briefcase, Cake, CalendarDays, Globe, GraduationCap, Heart, Mail, MapPin, Quote, UserRound } from 'lucide-react';
import { User } from '../../types';
import { GENDER_LABELS, RELATIONSHIP_LABELS, formatBirthday } from '../../utils/profileInfo';

/** Địa chỉ web người dùng nhập có thể thiếu "https://" → thêm vào để link mở đúng trang. */
function fullUrl(website: string) {
  if (/^https?:\/\//.test(website)) return website;
  return `https://${website}`;
}

interface AboutRow {
  label: string;
  icon: React.ElementType;
  value: React.ReactNode;
}

interface AboutItemProps {
  row: AboutRow;
}

/** Một dòng thông tin: biểu tượng + tên mục + giá trị (trống thì ghi "Chưa cập nhật"). */
const AboutItem: React.FC<AboutItemProps> = ({ row }) => {
  const Icon = row.icon;
  return (
    <div className="flex items-start gap-3 min-w-0">
      <span className="w-9 h-9 rounded-full bg-slate-100 text-slate-500 flex items-center justify-center shrink-0">
        <Icon className="w-[18px] h-[18px]" aria-hidden />
      </span>
      <div className="min-w-0">
        <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">{row.label}</span>
        <div className="text-slate-800 break-words">{row.value || <span className="text-slate-400">Chưa cập nhật</span>}</div>
      </div>
    </div>
  );
};

interface ProfileAboutTabProps {
  user: User;
  isMe: boolean;
}

/**
 * Tab "Giới thiệu" (bố cục giống Facebook): tiểu sử nổi bật ở trên, bên dưới là lưới 2 cột các mục có biểu tượng.
 * Khung rộng bằng thẻ đầu trang cá nhân để hai khung thẳng hàng. Mục nào trống thì ghi "Chưa cập nhật".
 */
export const ProfileAboutTab: React.FC<ProfileAboutTabProps> = ({ user, isMe }) => {
  const websiteLink = user.website && (
    <a href={fullUrl(user.website)} target="_blank" rel="noreferrer noopener" className="text-blue-600 hover:underline break-all">
      {user.website}
    </a>
  );
  const rows: AboutRow[] = [
    { label: 'Nơi làm việc', icon: Briefcase, value: user.workplace },
    { label: 'Học vấn', icon: GraduationCap, value: user.education },
    { label: 'Nơi sống', icon: MapPin, value: user.location },
    { label: 'Sinh nhật', icon: Cake, value: user.birthday && formatBirthday(user.birthday) },
    { label: 'Giới tính', icon: UserRound, value: user.gender && GENDER_LABELS[user.gender] },
    { label: 'Mối quan hệ', icon: Heart, value: user.relationship && RELATIONSHIP_LABELS[user.relationship] },
    { label: 'Website', icon: Globe, value: websiteLink },
    { label: 'Email', icon: Mail, value: isMe ? user.email : undefined }, // email chỉ hiện với chính chủ
    { label: 'Tham gia', icon: CalendarDays, value: new Date(user.joinDate).toLocaleDateString('vi-VN') },
  ];

  return (
    <section className="card p-5 sm:p-6 text-sm" aria-label="Giới thiệu">
      <h2 className="text-lg font-bold text-slate-900 mb-4">Giới thiệu</h2>
      <div className="flex items-start gap-3 rounded-xl bg-slate-50 px-4 py-3 mb-5">
        <Quote className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" aria-hidden />
        <div className="min-w-0">
          <span className="text-xs font-semibold text-slate-500 uppercase tracking-wider block">Tiểu sử</span>
          <p className="text-slate-800 break-words">{user.bio || <span className="text-slate-400">Chưa cập nhật</span>}</p>
        </div>
      </div>
      <div className="grid gap-x-8 gap-y-4 sm:grid-cols-2">
        {rows.map((row) => (
          <AboutItem key={row.label} row={row} />
        ))}
      </div>
    </section>
  );
};
