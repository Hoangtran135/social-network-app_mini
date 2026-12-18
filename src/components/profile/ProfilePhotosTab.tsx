import React from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { PostPages } from '../../hooks/usePostPages';
import { EmptyState, LoadMoreButton } from '../ui';

interface ProfilePhotosTabProps {
  pages: PostPages;
}

/**
 * Tab "Hình ảnh": ảnh lấy từ các bài đã tải. Còn bài cũ hơn thì có nút tải thêm để thấy ảnh trong đó.
 * Dùng Set để bỏ ảnh trùng (một ảnh có thể nằm ở nhiều bài, vd bài chia sẻ lại).
 */
export const ProfilePhotosTab: React.FC<ProfilePhotosTabProps> = ({ pages }) => {
  const photos = [...new Set(pages.list.flatMap((post) => post.images || []))];
  const emptyTitle = pages.hasMore ? 'Các bài gần đây không có hình ảnh' : 'Chưa có hình ảnh nào';

  return (
    <>
      {photos.length === 0 ? (
        <EmptyState icon={ImageIcon} title={emptyTitle} />
      ) : (
        <div className="card p-3 sm:p-6 grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 sm:gap-3">
          {photos.map((photo) => (
            <a
              key={photo}
              href={photo}
              target="_blank"
              rel="noreferrer noopener"
              className="block aspect-square rounded-2xl overflow-hidden bg-slate-100"
            >
              <img
                src={photo}
                alt=""
                loading="lazy"
                className="w-full h-full object-cover hover:scale-105 transition-transform duration-300"
              />
            </a>
          ))}
        </div>
      )}
      {pages.hasMore && (
        <LoadMoreButton loading={pages.isLoadingMore} onClick={pages.loadMore}>
          Xem ảnh trong các bài cũ hơn
        </LoadMoreButton>
      )}
    </>
  );
};
