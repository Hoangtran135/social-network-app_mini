import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Pin, Send } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useSocial } from '../../../context/SocialContext';
import { useConfirm } from '../../../context/ConfirmDialogContext';
import { Comment } from '../../../types';
import { timeAgo } from '../../../utils/format';
import { REACTIONS } from '../../../utils/reactions';
import { UserLinks } from '../../ui';
import { ReportButton } from '../../common/SystemReport';
import { reactionsOf } from './sortComments';
import { CommentReactionButton } from './CommentReactionButton';
import { CommentEditForm } from './CommentEditForm';

interface CommentItemProps {
  comment: Comment;
  postId: string;
  level?: 1 | 2 | 3; // cấp của bình luận: 1 = bình luận gốc, 2 = trả lời, 3 = trả lời của trả lời
  canReply?: boolean;
  isPinned?: boolean; // bình luận này đang được ghim
  canManage?: boolean; // người xem quản lý bài: được ghim và xoá bình luận của người khác
  children?: React.ReactNode; // các câu trả lời nằm ngay dưới bình luận này
}

interface ReplyFormProps {
  postId: string;
  comment: Comment;
  mentionAuthor: boolean; // viết sẵn tên người được trả lời ở đầu ô
  onDone: () => void;
}

/**
 * Ô trả lời một bình luận. Gửi lỗi thì giữ nguyên nội dung để không phải gõ lại.
 * Giống Facebook: trả lời một câu trả lời của người khác thì ô viết sẵn tên người đó ở đầu, để rõ đang nói với ai.
 */
const ReplyForm: React.FC<ReplyFormProps> = ({ postId, comment, mentionAuthor, onDone }) => {
  const { addComment } = useSocial();
  const [reply, setReply] = useState(mentionAuthor ? `${comment.author.name} ` : '');
  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reply.trim()) return;
    if (await addComment(postId, { content: reply, parentId: comment.id })) onDone();
  };
  return (
    <form onSubmit={submit} className="flex items-center gap-2 mt-2 pl-2">
      <input
        autoFocus
        value={reply}
        onChange={(e) => setReply(e.target.value)}
        placeholder={`Trả lời ${comment.author.name}...`}
        className="flex-1 min-w-0 text-xs bg-white border border-slate-200 rounded-full px-3.5 py-2 focus:outline-none focus:border-blue-400"
      />
      <button type="submit" aria-label="Gửi trả lời" disabled={!reply.trim()} className="p-2 rounded-full bg-blue-600 text-white disabled:opacity-40">
        <Send className="w-3.5 h-3.5" />
      </button>
    </form>
  );
};

interface CommentBubbleProps {
  comment: Comment;
}

/** Bong bóng nội dung: tên người viết, chữ, người được gắn thẻ, ảnh. */
const CommentBubble: React.FC<CommentBubbleProps> = ({ comment }) => (
  <div className="bg-white rounded-2xl p-2.5 border border-slate-200 inline-block max-w-full text-xs">
    <Link to={`/profile/${comment.author.id}`} className="font-semibold text-slate-900 hover:underline">
      {comment.author.name}
    </Link>
    <p className="text-slate-800 mt-0.5 whitespace-pre-line break-words">{comment.content}</p>
    {!!comment.taggedUsers?.length && (
      <p className="text-[11px] text-slate-500 mt-1">
        cùng với <UserLinks users={comment.taggedUsers} />
      </p>
    )}
    {comment.image && <img src={comment.image} alt="" className="mt-2 rounded-lg max-h-40" />}
  </div>
);

/** Một bình luận: nội dung và hàng nút Thích / Trả lời / Ghim / Sửa / Báo cáo / Xoá. */
export const CommentItem: React.FC<CommentItemProps> = ({
  comment,
  postId,
  level = 1,
  canReply = true,
  isPinned = false,
  canManage = false,
  children,
}) => {
  const { currentUser } = useAuth();
  const { deleteComment, pinComment } = useSocial();
  const confirm = useConfirm();
  const [replying, setReplying] = useState(false);
  const [editing, setEditing] = useState(false);
  const isReply = level > 1;
  const isMine = currentUser?.id === comment.author.id;
  const reactions = reactionsOf(comment);
  const topEmojis = [...new Set(reactions.map((reaction) => reaction.type))]
    .slice(0, 3)
    .map((type) => REACTIONS[type].emoji)
    .join('');

  const remove = async () => {
    if (await confirm('Xoá bình luận này?')) deleteComment(postId, comment.id);
  };

  return (
    <div id={`comment-${comment.id}`} className="flex items-start gap-2.5">
      <Link to={`/profile/${comment.author.id}`} aria-label={`Trang cá nhân của ${comment.author.name}`}>
        <img src={comment.author.avatar} alt="" className={`${isReply ? 'w-6 h-6' : 'w-7 h-7'} rounded-full object-cover shrink-0`} />
      </Link>
      <div className="flex-1 min-w-0">
        {isPinned && (
          <p className="flex items-center gap-1 pl-2 mb-1 text-[11px] font-semibold text-amber-600">
            <Pin className="w-3 h-3" /> Bình luận được ghim
          </p>
        )}
        {editing ? (
          <CommentEditForm postId={postId} comment={comment} onDone={() => setEditing(false)} />
        ) : (
          <CommentBubble comment={comment} />
        )}

        <div className="flex items-center flex-wrap gap-x-3 gap-y-1 text-[11px] font-semibold text-slate-500 mt-1 pl-2">
          <span>{timeAgo(comment.createdAt)}</span>
          {comment.editedAt && <span className="italic font-normal">(đã chỉnh sửa)</span>}
          <CommentReactionButton postId={postId} comment={comment} />
          {reactions.length > 0 && (
            <span title={`${reactions.length} cảm xúc`} className="bg-white border border-slate-200 rounded-full px-1.5 py-0.5 text-[11px]">
              {topEmojis} {reactions.length}
            </span>
          )}
          {canReply && (
            <button onClick={() => setReplying(!replying)} className="hover:underline">
              Trả lời
            </button>
          )}
          {canManage && !isReply && (
            <button onClick={() => pinComment(postId, comment.id)} className="hover:underline">
              {isPinned ? 'Bỏ ghim' : 'Ghim'}
            </button>
          )}
          {isMine && !editing && (
            <button onClick={() => setEditing(true)} className="hover:underline">
              Sửa
            </button>
          )}
          {!isMine && (
            <ReportButton targetType="comment" targetId={comment.id} label="Báo cáo bình luận" className="hover:underline">
              Báo cáo
            </ReportButton>
          )}
          {(isMine || canManage) && (
            <button onClick={remove} className="text-rose-500 hover:underline">
              Xoá
            </button>
          )}
        </div>

        {replying && <ReplyForm postId={postId} comment={comment} mentionAuthor={isReply && !isMine} onDone={() => setReplying(false)} />}
        {children && <div className="mt-2.5 pl-2 space-y-2.5 border-l-2 border-slate-100">{children}</div>}
      </div>
    </div>
  );
};
