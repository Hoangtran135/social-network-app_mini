import React from 'react';
import { MessageCircle, Users, UserX } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { useChatWindows } from '../../context/ChatWindowsContext';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { User } from '../../types';
import { textMatches } from '../../utils/textMatch';
import { EmptyState } from '../ui';
import { CardGrid, UserCard } from './UserCard';

interface FriendActionsProps {
  friend: User;
}

/** Hai nút dưới thẻ một người bạn: Nhắn tin và Huỷ kết bạn. */
const FriendActions: React.FC<FriendActionsProps> = ({ friend }) => {
  const { removeFriend, getOrCreateConversation } = useSocial();
  const { openChat } = useChatWindows();
  const confirm = useConfirm();

  const startChat = async () => {
    const conversationId = await getOrCreateConversation(friend);
    openChat(conversationId);
  };
  const unfriend = async () => {
    if (await confirm(`Huỷ kết bạn với ${friend.name}?`)) removeFriend(friend.id);
  };

  return (
    <>
      <button onClick={startChat} className="btn-secondary flex-1 flex items-center justify-center gap-1.5">
        <MessageCircle className="w-4 h-4" /> Nhắn tin
      </button>
      <button title="Huỷ kết bạn" aria-label="Huỷ kết bạn" onClick={unfriend} className="btn-secondary px-3">
        <UserX className="w-4 h-4" />
      </button>
    </>
  );
};

interface FriendsListTabProps {
  search: string;
  onShowSuggestions: () => void;
}

/** Tab "Bạn bè": danh sách bạn bè, lọc theo ô tìm kiếm (tên hoặc @username). */
export const FriendsListTab: React.FC<FriendsListTabProps> = ({ search, onShowSuggestions }) => {
  const { friends } = useSocial();
  const shownFriends = friends.filter((friend) => textMatches(`${friend.name} ${friend.username}`, search));

  return (
    <>
      {shownFriends.length === 0 && (
        <EmptyState
          icon={Users}
          title={search ? 'Không tìm thấy bạn bè nào' : 'Chưa có bạn bè nào'}
          description={search ? `Không có kết quả cho "${search}".` : 'Hãy xem tab Gợi ý để kết nối với mọi người!'}
        >
          {!search && (
            <button onClick={onShowSuggestions} className="btn-primary">
              Xem gợi ý kết bạn
            </button>
          )}
        </EmptyState>
      )}
      <CardGrid>
        {shownFriends.map((friend) => (
          <UserCard key={friend.id} user={friend} note={friend.location} actions={<FriendActions friend={friend} />} />
        ))}
      </CardGrid>
    </>
  );
};
