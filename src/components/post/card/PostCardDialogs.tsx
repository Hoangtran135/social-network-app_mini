import React from 'react';
import { useSocial } from '../../../context/SocialContext';
import { useChatWindows } from '../../../context/ChatWindowsContext';
import { Post } from '../../../types';
import { SystemReportDialog } from '../../common/SystemReport';
import { PostFormModal } from '../PostFormModal';
import { EditHistoryDialog, ReportDialog, SendToFriendDialog, ShareDialog, WhyDialog } from '../PostDialogs';

/** Các hộp thoại mở được từ thẻ bài viết. Mỗi lúc chỉ mở một cái. */
export type PostCardDialog = 'edit' | 'history' | 'share' | 'sendToFriend' | 'groupReport' | 'systemReport' | 'why';

interface PostCardDialogsProps {
  post: Post;
  dialog: PostCardDialog | null;
  onClose: () => void;
}

/**
 * Hiện hộp thoại đang mở. Khi gửi lỗi thì giữ hộp thoại lại (không gọi onClose) để người dùng không mất những gì vừa viết.
 */
export const PostCardDialogs: React.FC<PostCardDialogsProps> = ({
  post,
  dialog,
  onClose,
}) => {
  const { friends, getOrCreateConversation, sharePost, sharePostToChat, reportGroupPost } = useSocial();
  const { openChat } = useChatWindows();

  /** Gửi bài cho một người bạn qua tin nhắn rồi mở cửa sổ chat với người đó. */
  const sendToFriend = async (friendId: string) => {
    const friend = friends.find((item) => item.id === friendId)!;
    const conversationId = await getOrCreateConversation(friend);
    if (!conversationId) return; // không mở được cuộc trò chuyện (đã có thông báo lỗi)
    const sent = await sharePostToChat(conversationId, post.id);
    if (!sent) return;
    onClose();
    openChat(conversationId);
  };

  const share = async (message: string | undefined) => {
    if (await sharePost(post.id, message)) onClose();
  };

  const reportToGroup = async (reason: string) => {
    if (await reportGroupPost(post.groupId!, post.id, reason)) onClose();
  };

  switch (dialog) {
    case 'edit':
      return <PostFormModal post={post} onClose={onClose} />;
    case 'history':
      return <EditHistoryDialog post={post} onClose={onClose} />;
    case 'share':
      return <ShareDialog post={post} onShare={share} onClose={onClose} />;
    case 'sendToFriend':
      return <SendToFriendDialog friends={friends} onPick={sendToFriend} onClose={onClose} />;
    case 'groupReport':
      return <ReportDialog onSubmit={reportToGroup} onClose={onClose} />;
    case 'why':
      return <WhyDialog reasons={post.why || []} onClose={onClose} />;
    case 'systemReport':
      return <SystemReportDialog targetType="post" targetId={post.id} onClose={onClose} />;
    default:
      return null;
  }
};
