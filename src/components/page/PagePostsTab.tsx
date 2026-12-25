import React, { useState } from 'react';
import { FileText } from 'lucide-react';
import { Page } from '../../types';
import { usePostPages } from '../../hooks/usePostPages';
import { byPinnedThenNewest } from '../../utils/postOrder';
import { EmptyState } from '../ui';
import { PostPageList } from '../post/PostPageList';
import { PostFormModal } from '../post/PostFormModal';
import { CreatePostBox } from '../post/CreatePostBox';
import { isPageEditor } from './pageUi';

interface PagePostsTabProps {
  page: Page;
}

/**
 * Tab "Bài viết" của Trang: chủ trang / quản trị viên / biên tập viên có ô đăng bài (đăng với tư cách Trang);
 * bên dưới là các bài (tải theo trang).
 */
export const PagePostsTab: React.FC<PagePostsTabProps> = ({ page }) => {
  const [composing, setComposing] = useState(false);
  const isAdmin = isPageEditor(page);
  const pages = usePostPages(`/pages/${page.id}/posts`, (post) => post.pageId === page.id, byPinnedThenNewest);
  const emptyDescription = isAdmin ? 'Hãy đăng bài đầu tiên để người theo dõi biết đến trang.' : undefined;

  return (
    <div>
      {isAdmin && <CreatePostBox onClick={() => setComposing(true)} placeholder={`Đăng gì đó với tư cách ${page.name}...`} />}
      {composing && <PostFormModal pageId={page.id} pageName={page.name} onClose={() => setComposing(false)} />}
      <PostPageList
        pages={pages}
        errorTitle="Không tải được bài viết của trang"
        pageAdmin={isAdmin}
        empty={<EmptyState icon={FileText} title="Trang chưa có bài viết nào" description={emptyDescription} />}
      />
    </div>
  );
};
