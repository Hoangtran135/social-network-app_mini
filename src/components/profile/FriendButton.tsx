import React from 'react';
import { UserCheck, UserPlus, UserX } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { User } from '../../types';

interface FriendButtonProps {
  user: User;
}

/** Nút kết bạn có 4 trạng thái: đã là bạn / họ đã mời mình (Chấp nhận + Từ chối) / mình đã mời họ / chưa có gì. */
export const FriendButton: React.FC<FriendButtonProps> = ({ user }) => {
  const { friends, friendRequests, sentFriendRequests, removeFriend } = useSocial();
  const { sendFriendRequest, acceptFriendRequest, rejectFriendRequest, cancelFriendRequest } = useSocial();
  const confirm = useConfirm();
  const isFriend = friends.some((friend) => friend.id === user.id);
  const incoming = friendRequests.find((request) => request.sender.id === user.id); // họ đã gửi lời mời cho mình
  const sent = sentFriendRequests.find((request) => request.receiverId === user.id); // mình đã gửi lời mời cho họ

  const unfriend = async () => {
    if (await confirm(`Huỷ kết bạn với ${user.name}?`)) removeFriend(user.id);
  };

  if (isFriend) {
    return (
      <button onClick={unfriend} className="btn-secondary btn-stable">
        <UserCheck className="w-4 h-4 text-emerald-600" /> Bạn bè
      </button>
    );
  }
  if (incoming) {
    return (
      <>
        <button onClick={() => acceptFriendRequest(incoming.id)} className="btn-primary btn-stable">
          <UserPlus className="w-4 h-4" /> Chấp nhận kết bạn
        </button>
        <button onClick={() => rejectFriendRequest(incoming.id)} className="btn-secondary btn-stable">
          <UserX className="w-4 h-4" /> Từ chối
        </button>
      </>
    );
  }
  if (sent) {
    return (
      <button onClick={() => cancelFriendRequest(sent.id)} className="btn-secondary btn-stable">
        <UserPlus className="w-4 h-4" /> Huỷ lời mời
      </button>
    );
  }
  return (
    <button onClick={() => sendFriendRequest(user)} className="btn-primary btn-stable">
      <UserPlus className="w-4 h-4" /> Thêm bạn bè
    </button>
  );
};
