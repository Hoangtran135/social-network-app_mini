import React from 'react';

// "Skeleton" = khung xám nhấp nháy có hình dáng giống nội dung thật, hiện lúc dữ liệu đang tải
// để người dùng biết sắp có gì và trang không bị nhảy khi dữ liệu về.

interface SkeletonProps {
  className?: string;
}

/** Một khối xám nhấp nháy; className quyết định kích thước và hình dáng. */
export const Skeleton: React.FC<SkeletonProps> = ({ className = '' }) => (
  <div aria-hidden="true" className={`animate-pulse rounded-lg bg-slate-200 ${className}`} />
);

interface PostSkeletonProps {
  count?: number;
}

/** Khung bài viết giả hiện lúc đang tải bảng tin / trang theo hashtag. */
export const PostSkeleton: React.FC<PostSkeletonProps> = ({ count = 3 }) => (
  <div role="status" aria-label="Đang tải bài viết">
    {Array.from({ length: count }, (_, index) => (
      <div key={index} className="card mb-5 p-5 space-y-3">
        <div className="flex items-center gap-3">
          <Skeleton className="w-11 h-11 rounded-full" />
          <div className="space-y-2 flex-1">
            <Skeleton className="h-3 w-1/3" />
            <Skeleton className="h-2.5 w-1/5" />
          </div>
        </div>
        <Skeleton className="h-3 w-full" />
        <Skeleton className="h-3 w-4/5" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    ))}
  </div>
);

interface ListSkeletonProps {
  count?: number;
}

/** Danh sách dòng giả (thông báo, bạn bè...) lúc đang tải. */
export const ListSkeleton: React.FC<ListSkeletonProps> = ({ count = 5 }) => (
  <div role="status" aria-label="Đang tải danh sách" className="card rounded-2xl divide-y divide-slate-100">
    {Array.from({ length: count }, (_, index) => (
      <div key={index} className="p-4 flex items-center gap-3.5">
        <Skeleton className="w-12 h-12 rounded-2xl shrink-0" />
        <div className="space-y-2 flex-1">
          <Skeleton className="h-3 w-2/3" />
          <Skeleton className="h-2.5 w-1/4" />
        </div>
      </div>
    ))}
  </div>
);
