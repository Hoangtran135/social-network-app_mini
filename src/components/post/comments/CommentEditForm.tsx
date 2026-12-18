import React, { useState } from 'react';
import { useSocial } from '../../../context/SocialContext';
import { Comment } from '../../../types';

interface CommentEditFormProps {
  postId: string;
  comment: Comment;
  onDone: () => void;
}

/** Ô sửa nội dung một bình luận. Bình luận có ảnh thì được để trống chữ. */
export const CommentEditForm: React.FC<CommentEditFormProps> = ({
  postId,
  comment,
  onDone,
}) => {
  const { editComment } = useSocial();
  const [draft, setDraft] = useState(comment.content);
  const canSave = !!draft.trim() || !!comment.image;

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    if (await editComment(postId, comment.id, draft)) onDone();
  };

  return (
    <form onSubmit={save} className="space-y-1.5">
      <textarea
        autoFocus
        rows={2}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        aria-label="Sửa bình luận"
        className="w-full text-xs bg-white border border-blue-300 rounded-2xl p-2.5 focus:outline-none resize-none"
      />
      <div className="flex gap-2 text-[11px] font-semibold">
        <button type="submit" disabled={!canSave} className="px-3 py-1 rounded-full bg-blue-600 text-white disabled:opacity-40">
          Lưu
        </button>
        <button type="button" onClick={onDone} className="px-3 py-1 rounded-full bg-slate-200 text-slate-700">
          Huỷ
        </button>
      </div>
    </form>
  );
};
