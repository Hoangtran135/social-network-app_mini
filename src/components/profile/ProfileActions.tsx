import React from 'react';
import { Ban, Flag, MessageCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { useChatWindows } from '../../context/ChatWindowsContext';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { User } from '../../types';
import { ReportButton } from '../common/SystemReport';
import { FriendButton } from './FriendButton';

const DANGER_ICON_BUTTON = 'btn-secondary px-3 hover:!bg-rose-50 hover:!text-rose-600';

interface ProfileActionsProps {
  user: User;
  onFollowersChange: (count: number) => void;
}

/** Các nút trên trang cá nhân của người khác: kết bạn, theo dõi, nhắn tin, chặn, báo cáo. */
export const ProfileActions: React.FC<ProfileActionsProps> = ({
  user,
  onFollowersChange,
}) => {
  const { blockUser } = useAuth();
  const { following, followUser, unfollowUser, getOrCreateConversation } = useSocial();
  const { openChat } = useChatWindows();
  const confirm = useConfirm();
  const isFollowing = following.some((person) => person.id === user.id);

  const toggleFollow = async () => {
    const followersCount = isFollowing ? await unfollowUser(user) : await followUser(user);
    if (followersCount !== undefined) onFollowersChange(followersCount);
  };

  const startChat = async () => {
    const conversationId = await getOrCreateConversation(user);
    openChat(conversationId);
  };

  const block = async () => {
    const question = `Chặn ${user.name}? Hai bên sẽ không thể xem trang cá nhân, kết bạn hay nhắn tin cho nhau nữa.`;
    if (await confirm(question)) blockUser(user.id);
  };

  return (
    <>
      <FriendButton user={user} />
      <button
        onClick={toggleFollow}
        aria-pressed={isFollowing}
        className={`btn-stable ${isFollowing ? 'btn-secondary' : 'btn-primary'}`}
      >
        {isFollowing ? 'Đang theo dõi' : 'Theo dõi'}
      </button>
      <button onClick={startChat} className="btn-secondary">
        <MessageCircle className="w-4 h-4" /> Nhắn tin
      </button>
      <button title="Chặn người dùng" aria-label="Chặn người dùng" onClick={block} className={DANGER_ICON_BUTTON}>
        <Ban className="w-4 h-4" />
      </button>
      <ReportButton targetType="user" targetId={user.id} label="Báo cáo người dùng" className={DANGER_ICON_BUTTON}>
        <Flag className="w-4 h-4" />
      </ReportButton>
    </>
  );
};
