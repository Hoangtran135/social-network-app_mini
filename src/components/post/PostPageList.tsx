import React from 'react';
import { PostPages } from '../../hooks/usePostPages';
import { GroupRole } from '../../types';
import { ErrorState, LoadMoreButton, PostSkeleton } from '../ui';
import { PostCard } from './PostCard';

// Hiện danh sách bài viết tải theo trang (dữ liệu lấy từ hooks/usePostPages.ts):
// khung xương lúc đang tải, màn hình lỗi có nút "Thử lại", màn hình trống, các bài viết và nút "Xem thêm bài viết".

interface PostPageListProps {
  pages: PostPages;
  errorTitle: string;
  empty: React.ReactNode; // hiện khi không có bài nào
  groupRole?: GroupRole | null; // vai trò của người xem trong nhóm (danh sách bài của nhóm)
  pageAdmin?: boolean; // người xem là quản trị viên của Trang (danh sách bài của Trang)
}

export const PostPageList: React.FC<PostPageListProps> = ({ pages, errorTitle, empty, groupRole, pageAdmin }) => {
  const { list, status, hasMore, isLoadingMore, loadMore, reload } = pages;
  const isEmpty = list.length === 0;
  return (
    <>
      {status === 'loading' && isEmpty && <PostSkeleton count={2} />}
      {status === 'error' && <ErrorState title={errorTitle} onRetry={reload} />}
      {status === 'ready' && isEmpty && !hasMore && empty}
      {list.map((post) => (
        <PostCard key={post.id} post={post} groupRole={groupRole} pageAdmin={pageAdmin} />
      ))}
      {hasMore && (
        <LoadMoreButton loading={isLoadingMore} onClick={loadMore}>
          Xem thêm bài viết
        </LoadMoreButton>
      )}
    </>
  );
};
