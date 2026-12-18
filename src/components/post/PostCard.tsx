import React, { useRef, useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { usePostSignals } from '../../hooks/usePostSignals';
import { GroupRole, Post } from '../../types';
import { queueSignal } from '../../utils/postSignals';
import { CommentSection } from './CommentSection';
import { ImagePreview } from './PostDialogs';
import { getPostPermissions } from './card/permissions';
import { PostHeader } from './card/PostHeader';
import { PostOptionsMenu } from './card/PostOptionsMenu';
import { PostBody } from './card/PostBody';
import { PostStats } from './card/PostStats';
import { PostActions } from './card/PostActions';
import { PostCardDialog, PostCardDialogs } from './card/PostCardDialogs';

// Thẻ hiển thị MỘT bài viết (dùng ở bảng tin, trang cá nhân, trang nhóm, đã lưu...). Gồm các phần, từ trên xuống:
//   PostHeader  — tác giả, thời gian, quyền riêng tư, kèm menu "..." (PostOptionsMenu)
//   PostBody    — nội dung chữ, thăm dò ý kiến, nhãn chủ đề, video, lưới ảnh
//   PostStats   — số cảm xúc / bình luận / lượt chia sẻ
//   PostActions — hàng nút Thích, Bình luận, Chia sẻ, Lưu
//   CommentSection — khung bình luận (chỉ hiện khi mở)
// Các phần con nằm trong thư mục card/. Thẻ có id="post-<id>" để cuộn tới được khi bấm vào thông báo.

interface PostCardProps {
  post: Post;
  /** Vai trò của người xem trong nhóm của bài (chỉ truyền ở trang nhóm): quản trị viên được xoá bài người khác. */
  groupRole?: GroupRole | null;
  /** Người xem là quản trị viên của Trang đã đăng bài (chỉ truyền ở trang của Trang). */
  pageAdmin?: boolean;
  /** Mở sẵn khung bình luận và cuộn tới bình luận này (khi bấm vào thông báo). */
  focusCommentId?: string;
  /** Mở sẵn khung bình luận (trang xem một bài). */
  startWithComments?: boolean;
}

/** Những hộp thoại tự đóng khi nhấn phím Esc. (Hộp thoại sửa bài và báo cáo vi phạm tự xử lý phím Esc của chúng.) */
const CLOSE_ON_ESCAPE: PostCardDialog[] = ['history', 'share', 'sendToFriend', 'groupReport'];

export const PostCard: React.FC<PostCardProps> = ({
  post,
  groupRole = null,
  pageAdmin = false,
  focusCommentId,
  startWithComments = false,
}) => {
  const { currentUser } = useAuth();
  const [showComments, setShowComments] = useState(startWithComments || !!focusCommentId);
  const [dialog, setDialog] = useState<PostCardDialog | null>(null);
  const [previewImage, setPreviewImage] = useState<string | null>(null);
  const permissions = getPostPermissions(post, currentUser?.id, groupRole, pageAdmin);

  // Bài của người khác nằm trong màn hình đủ lâu → ghi nhận để gợi ý bài hợp sở thích hơn
  const articleRef = useRef<HTMLElement>(null);
  usePostSignals(articleRef, post.id, !permissions.isOwner);

  useEscapeKey(() => {
    setPreviewImage(null);
    if (dialog && CLOSE_ON_ESCAPE.includes(dialog)) setDialog(null);
  });

  const toggleComments = () => {
    if (!showComments) queueSignal({ postId: post.id, type: 'click' }); // mở bình luận = quan tâm tới bài
    setShowComments(!showComments);
  };

  return (
    <article ref={articleRef} id={`post-${post.id}`} className="card mb-5 scroll-mt-20">
      <PostHeader post={post} pageAdmin={pageAdmin} onShowHistory={() => setDialog('history')}>
        <PostOptionsMenu post={post} permissions={permissions} groupRole={groupRole} onOpenDialog={setDialog} />
      </PostHeader>
      <PostBody post={post} onOpenImage={setPreviewImage} />
      <PostStats post={post} onToggleComments={toggleComments} />
      <PostActions post={post} commentsOpen={showComments} onToggleComments={toggleComments} onOpenDialog={setDialog} />

      {showComments && <CommentSection post={post} canManage={permissions.canManage} focusCommentId={focusCommentId} />}

      <PostCardDialogs post={post} dialog={dialog} onClose={() => setDialog(null)} />
      {previewImage && <ImagePreview src={previewImage} onClose={() => setPreviewImage(null)} />}
    </article>
  );
};
