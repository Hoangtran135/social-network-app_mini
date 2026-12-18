import React from 'react';
import { Sparkles, UserPlus } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { User } from '../../types';
import { EmptyState, ErrorState } from '../ui';
import { CardGrid, UserCard } from './UserCard';
import { FriendSuggestions } from './useFriendSuggestions';

/** Dòng phụ dưới tên người được gợi ý: lý do gợi ý (vd "3 bạn chung · Cùng nơi làm việc"), không có thì nơi làm việc. */
function suggestionNote(user: User) {
  if (user.suggestionReasons?.length) return user.suggestionReasons.join(' · ');
  return user.workplace;
}

interface SuggestionsTabProps {
  suggestions: FriendSuggestions;
}

/** Tab "Gợi ý": những người có thể quen, mỗi thẻ có nút gửi lời mời kết bạn. */
export const SuggestionsTab: React.FC<SuggestionsTabProps> = ({ suggestions }) => {
  const { sendFriendRequest } = useSocial();
  const { users, failed, reload } = suggestions;

  return (
    <>
      {failed && users.length === 0 && <ErrorState title="Không tải được gợi ý kết bạn" onRetry={reload} />}
      {!failed && users.length === 0 && <EmptyState icon={Sparkles} title="Không còn gợi ý mới" />}
      <CardGrid>
        {users.map((user) => (
          <UserCard
            key={user.id}
            user={user}
            note={suggestionNote(user)}
            actions={
              <button onClick={() => sendFriendRequest(user)} className="btn-primary w-full">
                <UserPlus className="w-4 h-4" /> Thêm bạn bè
              </button>
            }
          />
        ))}
      </CardGrid>
    </>
  );
};
