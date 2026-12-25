import React, { useState } from 'react';
import { useConfirm } from '../../context/ConfirmDialogContext';
import { useManageAction } from '../../hooks/useManageAction';
import { Group } from '../../types';
import { api } from '../../utils/api';
import { JoinGroupModal } from './JoinGroupModal';

interface GroupJoinButtonsProps {
  group: Group;
  reload: () => Promise<void>;
  onLeft: () => void;
}

/**
 * Nút theo trạng thái thành viên của mình trong nhóm:
 *   chưa tham gia → "Xin tham gia" (nhóm có câu hỏi thì mở hộp thoại trả lời trước)
 *   đang chờ duyệt → "Huỷ yêu cầu"
 *   được mời → "Chấp nhận lời mời" (vào nhóm luôn) / "Từ chối"
 *   đã là thành viên (không phải chủ nhóm) → "Rời nhóm"
 * Làm xong thì tải lại nhóm (reload). Rời nhóm thành công thì gọi onLeft (trang chuyển về tab Bài viết).
 */
export const GroupJoinButtons: React.FC<GroupJoinButtonsProps> = ({
  group,
  reload,
  onLeft,
}) => {
  const confirm = useConfirm();
  const { act, busy } = useManageAction(reload);
  const [answering, setAnswering] = useState(false); // hộp thoại trả lời câu hỏi tham gia
  const isPending = group.myStatus === 'pending';

  const join = (answers: string[] = []) =>
    act(() => api.post(`/groups/${group.id}/join`, { answers }), 'Đã gửi yêu cầu tham gia, vui lòng chờ quản trị viên duyệt.');

  const clickJoin = () => {
    if (group.joinQuestions.length > 0) setAnswering(true);
    else join();
  };

  const acceptInvite = () => act(() => api.post(`/groups/${group.id}/invites/accept`), `Bạn đã tham gia nhóm ${group.name}.`);
  const declineInvite = () => act(() => api.delete(`/groups/${group.id}/invites`), 'Đã từ chối lời mời.');

  const leave = async () => {
    const question = isPending
      ? `Huỷ yêu cầu tham gia nhóm "${group.name}"?`
      : `Rời nhóm "${group.name}"? Các bài viết đang chờ duyệt của bạn trong nhóm sẽ bị xoá.`;
    if (!(await confirm(question))) return;
    const doneMessage = isPending ? 'Đã huỷ yêu cầu tham gia.' : `Bạn đã rời nhóm ${group.name}.`;
    const ok = await act(() => api.delete(`/groups/${group.id}/join`), doneMessage);
    if (ok) onLeft();
  };

  return (
    <>
      {group.myStatus === null && (
        <button onClick={clickJoin} disabled={busy} className="btn-primary btn-stable">
          Xin tham gia
        </button>
      )}
      {isPending && (
        <button onClick={leave} disabled={busy} className="btn-secondary btn-stable">
          Huỷ yêu cầu
        </button>
      )}
      {group.myStatus === 'invited' && (
        <>
          <button onClick={acceptInvite} disabled={busy} className="btn-primary btn-stable">
            Chấp nhận lời mời
          </button>
          <button onClick={declineInvite} disabled={busy} className="btn-secondary btn-stable">
            Từ chối
          </button>
        </>
      )}
      {group.myStatus === 'active' && group.myRole !== 'owner' && (
        <button onClick={leave} disabled={busy} className="btn-secondary btn-stable">
          Rời nhóm
        </button>
      )}
      {answering && (
        <JoinGroupModal
          group={group}
          onClose={() => setAnswering(false)}
          onSubmit={(answers) => {
            setAnswering(false);
            join(answers);
          }}
        />
      )}
    </>
  );
};
