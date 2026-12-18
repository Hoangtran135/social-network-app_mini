import React, { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useSocial } from '../context/SocialContext';
import { PostCard } from '../components/post/PostCard';
import { ErrorState, PageLoading } from '../components/ui';
import { api } from '../utils/api';
import { Group, GroupRole, Page, Post } from '../types';

// Trang xem MỘT bài viết (/post/:id): đích của kết quả tìm kiếm, liên kết được chia sẻ và thông báo bình luận (?comment=).
// Khung bình luận mở sẵn. Bài không tồn tại hoặc không có quyền xem → màn hình lỗi.
// Đầu trang có nút "Quay lại" và tiêu đề (h1) cho biết đây là bài của ai.
// Bài trong nhóm / của Trang: hỏi thêm vai trò của người xem ở đó, để quản trị viên vẫn thấy nút ghim, xoá bài như ở trang nhóm / trang.

/** Vai trò của người xem trong nhóm có bài này (null nếu bài không thuộc nhóm hoặc không lấy được). */
function useGroupRole(groupId?: string) {
  const [role, setRole] = useState<GroupRole | null>(null);
  useEffect(() => {
    setRole(null);
    if (!groupId) return;
    let stale = false; // đã chuyển sang bài khác → bỏ kết quả cũ
    const loadRole = async () => {
      try {
        const data = await api.get<{ group: Group }>(`/groups/${groupId}`);
        if (!stale) setRole(data.group.myRole);
      } catch {
        // không xem được nhóm → coi như người xem thường (role giữ null)
      }
    };
    loadRole();
    return () => {
      stale = true;
    };
  }, [groupId]);
  return role;
}

/** Người xem có phải quản trị viên của Trang đã đăng bài này không. */
function usePageAdmin(pageId?: string) {
  const [isAdmin, setIsAdmin] = useState(false);
  useEffect(() => {
    setIsAdmin(false);
    if (!pageId) return;
    let stale = false;
    const loadAdmin = async () => {
      try {
        const data = await api.get<{ page: Page }>(`/pages/${pageId}`);
        if (!stale) setIsAdmin(!!data.page.myRole);
      } catch {
        // không lấy được Trang → coi như người xem thường
      }
    };
    loadAdmin();
    return () => {
      stale = true;
    };
  }, [pageId]);
  return isAdmin;
}

/** Tiêu đề trang: bài của Trang → tên Trang; bài trong nhóm → tên nhóm; còn lại → tên tác giả. */
function postPageTitle(post: Post): string {
  if (post.pageName) return `Bài viết của ${post.pageName}`;
  if (post.groupName) return `Bài viết trong nhóm ${post.groupName}`;
  return `Bài viết của ${post.author.name}`;
}

export const PostPage: React.FC = () => {
  const { id = '' } = useParams();
  const focusCommentId = useSearchParams()[0].get('comment') || undefined; // ?comment=<id>: mở sẵn bình luận và cuộn tới đó
  const { posts, fetchPostById } = useSocial();
  const [status, setStatus] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    setStatus('loading');
    const loadPost = async () => {
      const post = await fetchPostById(id); // lỗi thì fetchPostById tự trả về null
      setStatus(post ? 'ready' : 'missing');
    };
    loadPost();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi bài; hàm lấy từ useSocial() được tạo mới mỗi lần render, đưa vào sẽ tải lại liên tục
  }, [id]);

  const post = posts.find((p) => p.id === id);
  const groupRole = useGroupRole(post?.groupId);
  const pageAdmin = usePageAdmin(post?.pageId);
  const navigate = useNavigate();

  /** Có trang trước trong lịch sử của ứng dụng thì quay lại đó; mở thẳng từ liên kết (tab mới) thì về bảng tin. */
  const goBack = () => {
    const hasPreviousPage = (window.history.state?.idx ?? 0) > 0;
    if (hasPreviousPage) navigate(-1);
    else navigate('/');
  };

  if (status === 'loading') return <PageLoading text="Đang tải bài viết..." />;
  if (status === 'missing' || !post) return <ErrorState title="Không tìm thấy bài viết" description="Bài viết có thể đã bị xoá hoặc bạn không có quyền xem." />;
  return (
    <div className="page-narrow">
      <div className="flex items-center gap-3 mb-3">
        <button type="button" onClick={goBack} className="icon-btn" aria-label="Quay lại" title="Quay lại">
          <ArrowLeft className="w-5 h-5" />
        </button>
        <h1 className="text-lg font-bold text-slate-800 truncate">{postPageTitle(post)}</h1>
      </div>
      <PostCard post={post} groupRole={groupRole} pageAdmin={pageAdmin} focusCommentId={focusCommentId} startWithComments />
    </div>
  );
};
