import React from 'react';
import { Link } from 'react-router-dom';
import { Page } from '../../types';
import { SquareAvatar } from '../ui';
import { ReasonLine, Stars, TopicBadges } from '../common/CommunityUi';
import { categoryLabel } from './pageUi';

// Thẻ giới thiệu một Trang (ảnh bìa, tên, danh mục, số người theo dõi, điểm đánh giá...) và lưới các thẻ, dùng ở /pages.

interface PageCardProps {
  page: Page;
}

export const PageCard: React.FC<PageCardProps> = ({ page }) => (
  <Link to={`/pages/${page.id}`} className="card w-full overflow-hidden flex flex-col hover:border-blue-300 hover:shadow-md transition">
    <div className="h-20 bg-gradient-to-r from-rose-500 to-orange-400">
      {page.cover && <img src={page.cover} alt="" loading="lazy" className="w-full h-full object-cover" />}
    </div>
    <div className="p-4 pt-0 flex-1">
      <SquareAvatar item={page} size="size-14 -mt-7 border-4 border-white shadow" className="text-xl" />
      <h3 className="mt-2 text-sm font-semibold text-slate-900 break-words line-clamp-2">{page.name}</h3>
      <p className="mt-1 text-xs text-slate-500">
        {categoryLabel(page.category)} · {page.followersCount} người theo dõi
      </p>
      {!!page.ratingCount && (
        <p className="mt-1 flex items-center gap-1 text-xs text-slate-500">
          <Stars value={page.ratingAvg ?? 0} className="w-3.5 h-3.5" /> {page.ratingAvg?.toFixed(1)} ({page.ratingCount})
        </p>
      )}
      {page.description && <p className="mt-2 text-xs text-slate-500 line-clamp-2 break-words">{page.description}</p>}
      <div className="mt-2">
        <TopicBadges topics={page.topics} limit={2} />
      </div>
      <ReasonLine reasons={page.reasons} />
    </div>
  </Link>
);

interface PageGridProps {
  pages: Page[];
}

/** Lưới thẻ Trang: 1 cột trên điện thoại, 2 cột màn vừa, 3 cột màn lớn. */
export const PageGrid: React.FC<PageGridProps> = ({ pages }) => (
  <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
    {pages.map((page) => (
      <li key={page.id} className="flex">
        <PageCard page={page} />
      </li>
    ))}
  </ul>
);
