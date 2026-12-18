import React from 'react';
import { Link, useParams } from 'react-router-dom';
import { Hash, ArrowLeft } from 'lucide-react';
import { usePostPages } from '../hooks/usePostPages';
import { PostPageList } from '../components/post/PostPageList';
import { PageHeader, EmptyState } from '../components/ui';

// Trang bài viết theo hashtag (/hashtag/:tag): mọi bài mình được xem có hashtag đó, mới nhất trước.

export const HashtagPage: React.FC = () => {
  const { tag = '' } = useParams<{ tag: string }>();
  const tagInPost = tag.toLowerCase(); // hashtag trong bài luôn là chữ thường
  const pages = usePostPages(`/posts?tag=${encodeURIComponent(tag)}`, (post) => !post.groupId && !post.kind && !!post.hashtags?.includes(tagInPost));

  return (
    <div className="page-narrow">
      <PageHeader
        icon={Hash}
        title={`#${tag}`}
        subtitle={pages.status === 'loading' ? 'Đang tải...' : `${pages.count} bài viết`}
        before={
          <Link to="/" aria-label="Về bảng tin" className="p-2 rounded-xl hover:bg-slate-100 text-slate-500">
            <ArrowLeft className="w-5 h-5" />
          </Link>
        }
      />
      <PostPageList
        pages={pages}
        errorTitle="Không tải được bài viết"
        empty={<EmptyState icon={Hash} title="Chưa có bài viết nào" description={`Chưa có ai đăng bài với #${tag}. Hãy là người đầu tiên!`} />}
      />
    </div>
  );
};
