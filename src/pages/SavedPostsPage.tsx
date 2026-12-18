import React from 'react';
import { Bookmark } from 'lucide-react';
import { usePostPages } from '../hooks/usePostPages';
import { PostPageList } from '../components/post/PostPageList';
import { PageHeader, EmptyState } from '../components/ui';

// Trang bài viết đã lưu (/saved): mọi bài mình đã bấm "Lưu bài viết", mới nhất trước. Bỏ lưu thì bài biến mất khỏi trang ngay.

export const SavedPostsPage: React.FC = () => {
  const pages = usePostPages('/posts/saved', (post) => !!post.isSaved);
  return (
    <div className="page-narrow">
      <PageHeader icon={Bookmark} iconColor="bg-amber-50 text-amber-600" title="Bài viết đã lưu" subtitle={`Bạn đã lưu ${pages.count} bài viết`} />
      <PostPageList
        pages={pages}
        errorTitle="Không tải được bài viết đã lưu"
        empty={
          <EmptyState
            icon={Bookmark}
            title="Chưa có bài viết nào được lưu"
            description='Bấm "Lưu bài viết" trong menu "..." của mỗi bài để xem lại sau.'
          />
        }
      />
    </div>
  );
};
