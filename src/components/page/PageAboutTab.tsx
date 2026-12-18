import React from 'react';
import { Clock, Globe, LucideIcon, Mail, MapPin, Phone, Tag, Users } from 'lucide-react';
import { Page } from '../../types';
import { categoryLabel } from './pageUi';

interface InfoRow {
  icon: LucideIcon;
  label: string;
  value: React.ReactNode;
}

/** Các dòng thông tin của Trang. Mục nào Trang không điền thì không có dòng đó. */
function infoRows(page: Page): InfoRow[] {
  const rows: InfoRow[] = [
    { icon: Tag, label: 'Danh mục', value: categoryLabel(page.category) },
    { icon: Users, label: 'Người theo dõi', value: `${page.followersCount} người` },
  ];
  if (page.website) {
    const link = (
      <a href={page.website} target="_blank" rel="noreferrer noopener" className="text-blue-600 hover:underline break-all">
        {page.website}
      </a>
    );
    rows.push({ icon: Globe, label: 'Website', value: link });
  }
  if (page.address) rows.push({ icon: MapPin, label: 'Địa chỉ', value: page.address });
  if (page.phone) {
    const link = (
      <a href={`tel:${page.phone}`} className="text-blue-600 hover:underline">
        {page.phone}
      </a>
    );
    rows.push({ icon: Phone, label: 'Điện thoại', value: link });
  }
  if (page.email) {
    const link = (
      <a href={`mailto:${page.email}`} className="text-blue-600 hover:underline break-all">
        {page.email}
      </a>
    );
    rows.push({ icon: Mail, label: 'Email', value: link });
  }
  if (page.hours) rows.push({ icon: Clock, label: 'Giờ mở cửa', value: page.hours });
  return rows;
}

interface PageAboutTabProps {
  page: Page;
}

/** Tab "Giới thiệu" của Trang (cũng hiện bên trái tab Bài viết trên màn hình lớn). */
export const PageAboutTab: React.FC<PageAboutTabProps> = ({ page }) => (
  <div className="card p-5 sm:p-6 space-y-5">
    <section>
      <h3 className="section-title mb-1">Giới thiệu</h3>
      <p className="text-sm text-slate-700 whitespace-pre-line break-words">{page.description || 'Trang chưa có phần giới thiệu.'}</p>
    </section>
    <dl className="space-y-3 text-sm">
      {infoRows(page).map(({ icon: Icon, label, value }) => (
        <div key={label} className="flex items-start gap-3">
          <Icon className="w-4 h-4 text-slate-400 mt-0.5 shrink-0" />
          <dt className="sr-only">{label}</dt>
          <dd className="text-slate-700 min-w-0">{value}</dd>
        </div>
      ))}
    </dl>
    <p className="text-xs text-slate-400">Tạo ngày {new Date(page.createdAt).toLocaleDateString('vi-VN')}</p>
  </div>
);
