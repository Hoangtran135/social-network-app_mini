import React, { useState } from 'react';
import {
  Bookmark,
  Copy,
  Edit2,
  EyeOff,
  Flag,
  HelpCircle,
  MessageSquare,
  MessageSquareOff,
  MoreHorizontal,
  Pin,
  ThumbsDown,
  Trash2,
} from 'lucide-react';
import { useSocial } from '../../../context/SocialContext';
import { useConfirm } from '../../../context/ConfirmDialogContext';
import { useClickOutside } from '../../../hooks/useClickOutside';
import { useCopyPostLink } from '../../../hooks/useCopyPostLink';
import { GroupRole, Post } from '../../../types';
import { topicLabel } from '../../../utils/topics';
import { MenuItem } from './MenuItem';
import { PostPermissions } from './permissions';
import { PostCardDialog } from './PostCardDialogs';

// Menu "..." ở góc thẻ bài viết. Mỗi người thấy những mục khác nhau tuỳ quyền của mình với bài (xem permissions.ts).

interface Props {
  post: Post;
  permissions: PostPermissions;
  groupRole: GroupRole | null;
  onOpenDialog: (dialog: PostCardDialog) => void;
}

export const PostOptionsMenu: React.FC<Props> = ({ post, permissions, groupRole, onOpenDialog }) => {
  const { toggleSavePost, togglePinPost, deletePost, hidePost, toggleComments } = useSocial();
  const { deleteGroupPost, deletePagePost, togglePinCommunityPost } = useSocial();
  const copyPostLink = useCopyPostLink();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const menuRef = useClickOutside(() => setOpen(false));

  const { isOwner, isGroupPost, isGroupAdmin, isWallOwner, isPageAdmin } = permissions;
  const isPending = post.groupStatus === 'pending';
  const firstTopic = post.topics?.[0];

  /** Bấm một mục: đóng menu rồi mới làm việc của mục đó. */
  const choose = (action: () => void) => () => {
    setOpen(false);
    action();
  };
  /** Như choose nhưng hỏi lại trước (dùng cho các nút xoá): người dùng đồng ý mới làm. */
  const chooseAfterConfirm = (question: string, action: () => void) =>
    choose(async () => {
      if (await confirm(question)) action();
    });

  return (
    <div className="relative" ref={menuRef}>
      <button
        onClick={() => setOpen(!open)}
        aria-label="Tuỳ chọn bài viết"
        aria-expanded={open}
        className="p-2 rounded-full hover:bg-slate-100 text-slate-500"
      >
        <MoreHorizontal className="w-5 h-5" />
      </button>
      {open && (
        <div className="animate-pop absolute right-0 mt-1 w-56 bg-white rounded-2xl shadow-xl border border-slate-200 py-1.5 z-30 text-xs font-semibold">
          {/* ----- Mục cho mọi người ----- */}
          {!!post.why?.length && (
            <MenuItem icon={HelpCircle} label="Vì sao tôi thấy bài này?" onClick={choose(() => onOpenDialog('why'))} />
          )}
          {!isGroupPost && (
            <MenuItem
              icon={Bookmark}
              label={post.isSaved ? 'Bỏ lưu bài viết' : 'Lưu bài viết'}
              onClick={choose(() => toggleSavePost(post.id))}
            />
          )}
          {!isOwner && <MenuItem icon={EyeOff} label="Ẩn bài viết" onClick={choose(() => hidePost(post.id))} />}
          {!isOwner && firstTopic && (
            <MenuItem
              icon={ThumbsDown}
              label={`Không quan tâm ${topicLabel(firstTopic)}`}
              onClick={choose(() => hidePost(post.id, topicLabel(firstTopic)))}
            />
          )}
          <MenuItem icon={Copy} label="Sao chép liên kết" onClick={choose(() => copyPostLink(post))} />
          {isGroupPost && !isOwner && !!groupRole && !isPending && (
            <MenuItem icon={Flag} label="Báo cáo bài viết" onClick={choose(() => onOpenDialog('groupReport'))} />
          )}
          {!isOwner && <MenuItem icon={Flag} label="Báo cáo vi phạm" onClick={choose(() => onOpenDialog('systemReport'))} />}

          {/* ----- Mục cho quản trị viên nhóm / Trang và chủ tường ----- */}
          {((isGroupAdmin && !isPending) || isPageAdmin) && (
            <MenuItem
              icon={Pin}
              label={post.pinned ? 'Bỏ ghim bài viết' : `Ghim vào đầu ${isGroupPost ? 'nhóm' : 'trang'}`}
              onClick={choose(() => togglePinCommunityPost(post))}
            />
          )}
          {isPageAdmin && !isOwner && (
            <MenuItem
              icon={Trash2}
              label="Xoá khỏi trang"
              danger
              onClick={chooseAfterConfirm('Xoá bài viết này khỏi trang?', () => deletePagePost(post.pageId!, post.id))}
            />
          )}
          {isGroupAdmin && !isOwner && (
            <MenuItem
              icon={Trash2}
              label="Xoá khỏi nhóm"
              danger
              onClick={chooseAfterConfirm('Xoá bài viết này khỏi nhóm?', () => deleteGroupPost(post.groupId!, post.id))}
            />
          )}
          {isWallOwner && !isOwner && (
            <MenuItem
              icon={Trash2}
              label="Xoá khỏi trang cá nhân"
              danger
              onClick={chooseAfterConfirm('Xoá bài viết này khỏi trang cá nhân của bạn?', () => deletePost(post.id))}
            />
          )}

          {/* ----- Mục cho tác giả ----- */}
          {isOwner && !isGroupPost && (
            <MenuItem
              icon={Pin}
              label={post.pinned ? 'Bỏ ghim bài viết' : 'Ghim bài viết'}
              onClick={choose(() => togglePinPost(post.id))}
            />
          )}
          {isOwner && (
            <>
              <MenuItem
                icon={post.commentsDisabled ? MessageSquare : MessageSquareOff}
                label={post.commentsDisabled ? 'Bật bình luận' : 'Tắt bình luận'}
                onClick={choose(() => toggleComments(post.id))}
              />
              <MenuItem icon={Edit2} label="Chỉnh sửa bài viết" onClick={choose(() => onOpenDialog('edit'))} />
              <MenuItem
                icon={Trash2}
                label="Xoá bài viết"
                danger
                onClick={chooseAfterConfirm('Bạn có chắc muốn xoá bài viết này?', () => deletePost(post.id))}
              />
            </>
          )}
        </div>
      )}
    </div>
  );
};
