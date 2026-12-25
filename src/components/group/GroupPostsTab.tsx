import React, { useEffect, useState } from 'react';
import { Clock, FileText, Lock } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { usePostPages } from '../../hooks/usePostPages';
import { Group, Post } from '../../types';
import { byNewest, byPinnedThenNewest } from '../../utils/postOrder';
import { EmptyState } from '../ui';
import { PostCard } from '../post/PostCard';
import { PostPageList } from '../post/PostPageList';
import { PostFormModal } from '../post/PostFormModal';
import { CreatePostBox } from '../post/CreatePostBox';
import { GroupHashtagFilter } from './GroupHashtagFilter';

interface GroupPostsTabProps {
  group: Group;
}

/**
 * Tab "Bài viết" của nhóm: ô đăng bài (thành viên), bài của mình đang chờ duyệt, rồi các bài đã duyệt (tải theo trang).
 * Có hàng hashtag hay dùng để lọc bài (lọc trên server bằng ?hashtag=).
 * Nhóm riêng tư mà chưa tham gia thì chỉ hiện lời mời tham gia (không tải bài).
 */
export const GroupPostsTab: React.FC<GroupPostsTabProps> = ({ group }) => {
  const { currentUser } = useAuth();
  const { posts, loadPendingGroupPosts } = useSocial();
  const [composing, setComposing] = useState(false);
  const [hashtag, setHashtag] = useState(''); // '' = không lọc
  const isMember = group.myStatus === 'active';
  const isLocked = group.privacy === 'private' && !isMember;
  const canAnnounce = group.myRole === 'owner' || group.myRole === 'admin';

  // Bài đã duyệt: tải theo trang (nhóm khoá thì truyền null = không tải)
  const isApprovedPost = (post: Post) =>
    post.groupId === group.id && post.groupStatus !== 'pending' && (!hashtag || !!post.hashtags?.includes(hashtag));
  const basePath = `/groups/${group.id}/posts`;
  const postsPath = hashtag ? `${basePath}?hashtag=${encodeURIComponent(hashtag)}` : basePath;
  const pages = usePostPages(isLocked ? null : postsPath, isApprovedPost, byPinnedThenNewest);

  // Sang nhóm khác thì bỏ lọc
  useEffect(() => {
    setHashtag('');
  }, [group.id]);

  // Bài của chính mình đang chờ duyệt
  useEffect(() => {
    if (isMember) loadPendingGroupPosts(group.id);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi nhóm hoặc trạng thái thành viên; hàm lấy từ useSocial() được tạo mới mỗi lần render, đưa vào sẽ tải lại liên tục
  }, [group.id, isMember]);

  if (isLocked) {
    return (
      <EmptyState
        icon={Lock}
        title="Đây là nhóm riêng tư"
        description="Hãy tham gia nhóm để xem bài viết và trò chuyện cùng các thành viên."
      />
    );
  }

  const myPending = posts
    .filter((post) => post.groupId === group.id && post.groupStatus === 'pending' && post.author.id === currentUser?.id)
    .sort(byNewest);
  const emptyDescription = isMember ? 'Hãy là người đầu tiên chia sẻ điều gì đó với nhóm!' : 'Tham gia nhóm để đăng bài đầu tiên.';

  return (
    <div>
      {isMember && (
        <>
          <CreatePostBox onClick={() => setComposing(true)} placeholder={`Viết gì đó cho nhóm ${group.name}...`} />
          {group.postApproval && group.myRole === 'member' && (
            <p className="-mt-2 mb-5 flex items-center gap-2 text-xs text-slate-500">
              <Clock className="w-3.5 h-3.5" /> Bài viết của bạn sẽ hiện sau khi quản trị viên duyệt.
            </p>
          )}
        </>
      )}
      {composing && (
        <PostFormModal groupId={group.id} groupName={group.name} canAnnounce={canAnnounce} onClose={() => setComposing(false)} />
      )}

      <GroupHashtagFilter groupId={group.id} value={hashtag} onChange={setHashtag} />

      {myPending.length > 0 && (
        <div className="mb-5">
          <h3 className="field-label mb-2">Bài viết của bạn đang chờ duyệt</h3>
          {myPending.map((post) => (
            <PostCard key={post.id} post={post} groupRole={group.myRole} />
          ))}
        </div>
      )}

      <PostPageList
        pages={pages}
        errorTitle="Không tải được bài viết của nhóm"
        groupRole={group.myRole}
        empty={
          myPending.length === 0 && (
            <EmptyState
              icon={FileText}
              title={hashtag ? `Chưa có bài viết nào với #${hashtag}` : 'Nhóm chưa có bài viết nào'}
              description={hashtag ? undefined : emptyDescription}
            />
          )
        }
      />
    </div>
  );
};
