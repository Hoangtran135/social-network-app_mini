import React, { useState } from 'react';
import { Image as ImageIcon, Loader2, Send, Trash2, UserPlus } from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { useSocial } from '../../../context/SocialContext';
import { useFileUpload } from '../../../hooks/useFileUpload';
import { useMention } from '../../../hooks/useMention';
import { toggleId } from '../../../utils/toggleId';
import { UserLinks } from '../../ui';
import { FriendPicker } from '../../common/FriendPicker';
import { MentionSuggestions } from '../MentionSuggestions';

interface CommentFormProps {
  postId: string;
}

/** Ô viết bình luận mới: chữ, một ảnh đính kèm, gắn thẻ bạn bè (gõ @ hoặc chọn từ danh sách). */
export const CommentForm: React.FC<CommentFormProps> = ({ postId }) => {
  const { currentUser } = useAuth();
  const { addComment, friends } = useSocial();
  const [text, setText] = useState('');
  const [image, setImage] = useState('');
  const [taggedIds, setTaggedIds] = useState<string[]>([]);
  const [showTagPicker, setShowTagPicker] = useState(false);

  const tagFriend = (friendId: string) => setTaggedIds((ids) => (ids.includes(friendId) ? ids : [...ids, friendId]));
  const mention = useMention(text, setText, friends, (friend) => tagFriend(friend.id));
  const imageUpload = useFileUpload((files) => setImage(files[0].url));
  const taggedUsers = friends.filter((friend) => taggedIds.includes(friend.id));
  const isEmpty = !text.trim() && !image;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEmpty) return;
    // Xoá ô nhập ngay cho cảm giác nhanh; gửi lỗi thì trả lại bên dưới
    setText('');
    setImage('');
    setTaggedIds([]);
    setShowTagPicker(false);
    mention.reset();
    const sent = await addComment(postId, { content: text, image: image || undefined, taggedUserIds: taggedIds });
    if (sent) return;
    // Gửi lỗi → trả lại những gì vừa viết (trừ khi người dùng đã gõ bình luận khác) để không phải viết lại
    setText((current) => current || text);
    setImage((current) => current || image);
    setTaggedIds((current) => (current.length > 0 ? current : taggedIds));
  };

  return (
    <form onSubmit={submit} className="flex items-start gap-2.5">
      <img src={currentUser?.avatar} alt="" className="w-8 h-8 rounded-full object-cover shrink-0" />
      <div className="flex-1 min-w-0 bg-white rounded-2xl border border-slate-200 p-2 focus-within:border-blue-400 focus-within:ring-2 focus-within:ring-blue-500/10">
        <div className="relative">
          <textarea
            ref={mention.textareaRef}
            rows={2}
            value={text}
            onChange={mention.onChange}
            placeholder="Viết bình luận... (gõ @ để gắn thẻ)"
            className="w-full text-xs resize-none focus:outline-none p-1"
          />
          <MentionSuggestions matches={mention.matches} onSelect={mention.select} />
        </div>
        {image && (
          <div className="relative inline-block mt-2">
            <img src={image} alt="" className="h-16 rounded-lg" />
            <button
              type="button"
              aria-label="Bỏ ảnh"
              onClick={() => setImage('')}
              className="absolute top-1 right-1 p-1 bg-slate-900/80 text-white rounded-full"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        )}
        {taggedUsers.length > 0 && (
          <p className="text-[11px] text-slate-500 mt-1">
            cùng với <UserLinks users={taggedUsers} />
          </p>
        )}

        <div className="flex items-center justify-between pt-1 border-t border-slate-100 mt-1 text-slate-400">
          <div className="flex gap-1">
            <input ref={imageUpload.inputRef} type="file" accept="image/*" className="hidden" onChange={imageUpload.onChange} />
            <button
              type="button"
              title="Đính kèm ảnh"
              aria-label="Đính kèm ảnh"
              onClick={imageUpload.open}
              className="p-1.5 rounded-md hover:text-emerald-600 hover:bg-slate-50"
            >
              {imageUpload.isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              title="Gắn thẻ bạn bè"
              aria-label="Gắn thẻ bạn bè"
              onClick={() => setShowTagPicker(!showTagPicker)}
              className={`p-1.5 rounded-md hover:text-blue-600 hover:bg-slate-50 ${showTagPicker ? 'text-blue-600' : ''}`}
            >
              <UserPlus className="w-4 h-4" />
            </button>
          </div>
          <button
            type="submit"
            aria-label="Gửi bình luận"
            disabled={isEmpty || imageUpload.isUploading}
            className="p-2 rounded-full bg-blue-600 text-white disabled:opacity-40"
          >
            <Send className="w-3.5 h-3.5" />
          </button>
        </div>
        {showTagPicker && (
          <div className="mt-2">
            <FriendPicker friends={friends} selectedIds={taggedIds} onToggle={(id) => setTaggedIds(toggleId(taggedIds, id))} />
          </div>
        )}
      </div>
    </form>
  );
};
