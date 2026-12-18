import React from 'react';
import { UserPlus } from 'lucide-react';
import { useSocial } from '../../context/SocialContext';
import { EmptyState } from '../ui';
import { CardGrid, UserCard } from './UserCard';

/** Tab "Lời mời": lời mời gửi đến mình (Chấp nhận / Từ chối) và lời mời mình đã gửi (Huỷ lời mời). */
export const FriendRequestsTab: React.FC = () => {
  const { friendRequests, sentFriendRequests, acceptFriendRequest, rejectFriendRequest, cancelFriendRequest } = useSocial();
  // Lời mời đã gửi mà chưa có thông tin người nhận (dữ liệu chưa tải xong) thì chưa hiện
  const sentWithReceiver = sentFriendRequests.filter((request) => request.receiver);

  return (
    <>
      {friendRequests.length === 0 && sentFriendRequests.length === 0 && (
        <EmptyState icon={UserPlus} title="Không có lời mời kết bạn nào" description="Khi có người gửi lời mời, bạn sẽ thấy ở đây." />
      )}
      {friendRequests.length > 0 && <h3 className="field-label mb-3">Lời mời đã nhận ({friendRequests.length})</h3>}
      <CardGrid>
        {friendRequests.map((request) => (
          <UserCard
            key={request.id}
            user={request.sender}
            actions={
              <>
                <button onClick={() => acceptFriendRequest(request.id)} className="btn-primary flex-1">
                  Chấp nhận
                </button>
                <button onClick={() => rejectFriendRequest(request.id)} className="btn-secondary flex-1">
                  Từ chối
                </button>
              </>
            }
          />
        ))}
      </CardGrid>

      {sentFriendRequests.length > 0 && (
        <>
          <h3 className="field-label mt-8 mb-3">Lời mời đã gửi ({sentFriendRequests.length})</h3>
          <CardGrid>
            {sentWithReceiver.map((request) => (
              <UserCard
                key={request.id}
                user={request.receiver!}
                actions={
                  <button onClick={() => cancelFriendRequest(request.id)} className="btn-secondary w-full">
                    Huỷ lời mời
                  </button>
                }
              />
            ))}
          </CardGrid>
        </>
      )}
    </>
  );
};
