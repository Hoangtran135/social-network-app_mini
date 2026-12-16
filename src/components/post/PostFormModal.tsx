import React, { useEffect, useState } from 'react';
import { Smile, X, Image as ImageIcon, Trash2, Loader2, UserPlus, Video as VideoIcon, MapPin, Tag, BarChart3 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { Post, Privacy, User } from '../../types';
import { useFileUpload } from '../../hooks/useFileUpload';
import { useMention } from '../../hooks/useMention';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { feelingText } from '../../utils/format';
import { FriendPicker, toggleId } from '../FriendPicker';
import { MentionSuggestions } from './MentionSuggestions';
import { TopicPicker } from '../TopicPicker';
import { PollEditor } from './PollParts';
import { PollDraft, cleanPoll, emptyPoll } from '../../utils/poll';
import { clearPostDraft, loadPostDraft, savePostDraft } from '../../utils/postDraft';

// Hộp thoại đăng bài MỚI hoặc SỬA bài (có truyền post = đang sửa bài đó).
// Gồm: nội dung (gõ @ để gắn thẻ, #hashtag tự thành liên kết), quyền riêng tư, ảnh HOẶC video, cảm xúc, check-in vị trí, gắn thẻ bạn bè.
// wallOwner: có giá trị khi đăng lên tường người khác (mở từ trang cá nhân của họ).
// Bài mới trên tường của mình có bản nháp tự lưu (xem utils/postDraft.ts).
// Cách dùng: {open && <PostFormModal onClose={() => setOpen(false)} />}

const FEELINGS = ['hạnh phúc 😊', 'hào hứng 🌟', 'thư giãn ☕', 'tuyệt vời 🌄', 'đang ăn 🍕', 'đang du lịch ✈️', 'đang code 💻', 'yêu đời ❤️'];

/** Tiêu đề hộp thoại và chữ trên nút đăng, tuỳ theo đang sửa bài hay đăng lên trang / nhóm / tường bạn bè / tường mình. */
function formTexts(options: { isEdit: boolean; pageId?: string; pageName?: string; groupId?: string; groupName?: string; wallOwner?: User }) {
  if (options.isEdit) return { title: 'Chỉnh sửa bài viết', submit: 'Lưu thay đổi' };
  if (options.pageId) return { title: `Đăng lên trang ${options.pageName || ''}`.trim(), submit: 'Đăng lên trang' };
  if (options.groupId) return { title: `Đăng vào nhóm ${options.groupName || ''}`.trim(), submit: 'Đăng vào nhóm' };
  if (options.wallOwner) return { title: `Đăng lên tường của ${options.wallOwner.name}`, submit: 'Đăng lên tường' };
  return { title: 'Tạo bài viết mới', submit: 'Đăng bài viết' };
}

export const PostFormModal: React.FC<{ post?: Post; wallOwner?: User; groupId?: string; groupName?: string; pageId?: string; pageName?: string; canAnnounce?: boolean; onClose: () => void }> = ({ post, wallOwner, groupId, groupName, pageId, pageName, canAnnounce = false, onClose }) => {
  const { createPost, createGroupPost, createPagePost, updatePost, friends } = useSocial();
  const { currentUser } = useAuth();
  const isEdit = !!post;
  const texts = formTexts({ isEdit, pageId, pageName, groupId, groupName, wallOwner });
  const userId = currentUser ? currentUser.id : 'guest';

  // Bản nháp chỉ dùng khi đăng bài mới lên tường của chính mình
  const usesDraft = !isEdit && !wallOwner && !groupId && !pageId;
  const [savedDraft] = useState(() => (usesDraft ? loadPostDraft(userId) : '')); // bản nháp có sẵn lúc mở hộp thoại
  const [showDraftNote, setShowDraftNote] = useState(savedDraft !== '');

  const [content, setContent] = useState(post?.content || savedDraft);
  const [privacy, setPrivacy] = useState<Privacy>(post?.privacy || 'public');
  const [feeling, setFeeling] = useState(post?.feeling || '');
  const [location, setLocation] = useState(post?.location || '');
  const [images, setImages] = useState<string[]>(post?.images || []);
  const [video, setVideo] = useState(post?.video || '');
  const [taggedIds, setTaggedIds] = useState<string[]>([]);
  const [topics, setTopics] = useState<string[]>(post?.topics || []); // nhãn chủ đề: để trống = hệ thống tự gán theo nội dung
  const [panel, setPanel] = useState<'feelings' | 'tags' | 'location' | 'topics' | null>(null);
  const [poll, setPoll] = useState<PollDraft | null>(null); // thăm dò ý kiến (chỉ khi đăng mới)
  const [announcement, setAnnouncement] = useState(false); // quản trị viên nhóm: đăng dưới dạng thông báo của nhóm
  const validPoll = cleanPoll(poll);

  const mention = useMention(content, setContent, friends, (f) => setTaggedIds((ids) => (ids.includes(f.id) ? ids : [...ids, f.id])));
  const imageUpload = useFileUpload((files) => setImages((list) => [...list, ...files.map((f) => f.url)]));
  const videoUpload = useFileUpload((files) => setVideo(files[0].url));

  useEscapeKey(onClose);

  // Mỗi lần nội dung đổi thì lưu lại bản nháp
  useEffect(() => {
    if (usesDraft) savePostDraft(userId, content);
  }, [usesDraft, userId, content]);

  const discardDraft = () => {
    clearPostDraft(userId);
    setContent('');
    setShowDraftNote(false);
  };

  const isUploading = imageUpload.isUploading || videoUpload.isUploading;
  const isEmpty = !content.trim() && images.length === 0 && !video && !validPoll;
  const taggedUsers = friends.filter((f) => taggedIds.includes(f.id));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isEmpty || isUploading) return;
    const data = { content, privacy, feeling: feeling || undefined, images, video: video || undefined, topics, poll: validPoll };
    // Sửa bài gửi cả chuỗi rỗng để XOÁ vị trí; đăng mới thì bỏ trống = không gửi
    if (isEdit) updatePost(post.id, { content, privacy, feeling: feeling || undefined, images, video: video || undefined, topics, location: location.trim() });
    else if (pageId) createPagePost(pageId, { content, images, video: video || undefined, poll: validPoll });
    else if (groupId) createGroupPost(groupId, { content, images, video: video || undefined, feeling: feeling || undefined, location: location.trim() || undefined, poll: validPoll, announcement: announcement || undefined });
    else createPost({ ...data, location: location.trim() || undefined, wallOwner, taggedUserIds: taggedIds });
    if (usesDraft) clearPostDraft(userId); // đã đăng thì không cần bản nháp nữa
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center sm:p-4" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form
        onSubmit={handleSubmit}
        role="dialog"
        aria-modal="true"
        aria-label="Đăng bài"
        className="animate-pop bg-white rounded-t-3xl sm:rounded-2xl max-w-lg w-full p-5 shadow-2xl space-y-4 max-h-[92dvh] overflow-y-auto overscroll-contain"
      >
        <div className="flex items-center justify-between pb-3 border-b border-slate-100">
          <h3 className="section-title">{texts.title}</h3>
          <button type="button" aria-label="Đóng" onClick={onClose} className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex items-center gap-3">
          <img src={currentUser?.avatar} alt="" className="w-11 h-11 rounded-full object-cover shrink-0" />
          <div className="min-w-0">
            <div className="font-semibold text-sm text-slate-800 break-words">
              {currentUser?.name}
              {feeling && <span className="font-normal text-slate-500 text-xs"> {feelingText(feeling)}</span>}
              {taggedUsers.length > 0 && <span className="font-normal text-slate-500 text-xs"> cùng với {taggedUsers.map((u) => u.name).join(', ')}</span>}
              {location.trim() && <span className="font-normal text-slate-500 text-xs"> tại {location.trim()}</span>}
            </div>
            {pageId ? (
              <span className="inline-block mt-1 text-[11px] font-semibold text-slate-600 bg-slate-100 rounded-lg px-2 py-0.5">🌐 Công khai · đăng với tư cách trang</span>
            ) : isEdit && post?.groupId ? (
              <span className="inline-block mt-1 text-[11px] font-semibold text-slate-600 bg-slate-100 rounded-lg px-2 py-0.5">👥 Bài trong nhóm</span>
            ) : groupId ? (
              <span className="inline-block mt-1 text-[11px] font-semibold text-slate-600 bg-slate-100 rounded-lg px-2 py-0.5">👥 Thành viên nhóm</span>
            ) : (
              <select value={privacy} onChange={(e) => setPrivacy(e.target.value as Privacy)} aria-label="Quyền riêng tư" className="mt-1 text-[11px] font-semibold text-slate-600 bg-slate-100 rounded-lg px-2 py-0.5">
                <option value="public">🌐 Công khai</option>
                <option value="friends">👥 Bạn bè</option>
                <option value="only_me">🔒 Chỉ mình tôi</option>
              </select>
            )}
          </div>
        </div>

        {showDraftNote && (
          <p className="flex items-center justify-between gap-2 text-xs text-slate-500 bg-slate-50 rounded-xl px-3 py-2">
            Đã khôi phục bản nháp bạn viết dở.
            <button type="button" onClick={discardDraft} className="font-semibold text-rose-600 hover:underline">
              Bỏ bản nháp
            </button>
          </p>
        )}

        <div className="relative">
          <textarea
            ref={mention.textareaRef}
            rows={4}
            autoFocus
            value={content}
            onChange={mention.onChange}
            placeholder={wallOwner ? `Viết gì đó cho ${wallOwner.name}...` : 'Bạn đang nghĩ gì thế? (gõ @ để gắn thẻ bạn bè)'}
            className="w-full text-sm resize-none focus:outline-none min-h-24"
          />
          <MentionSuggestions matches={mention.matches} onSelect={mention.select} />
        </div>

        {images.length > 0 && (
          <div className="grid grid-cols-3 gap-2">
            {images.map((img, i) => (
              <div key={img} className="relative aspect-square rounded-lg overflow-hidden">
                <img src={img} alt="" className="w-full h-full object-cover" />
                <button type="button" aria-label="Bỏ ảnh" onClick={() => setImages(images.filter((_, j) => j !== i))} className="absolute top-1 right-1 p-1 bg-slate-900/80 text-white rounded-full">
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
        {video && (
          <div className="relative">
            <video src={video} controls className="w-full max-h-64 rounded-xl bg-black" />
            <button type="button" aria-label="Bỏ video" onClick={() => setVideo('')} className="absolute top-2 right-2 p-1.5 bg-slate-900/80 text-white rounded-full">
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
        {isUploading && (
          <p className="flex items-center gap-2 text-xs text-slate-500">
            <Loader2 className="w-4 h-4 animate-spin" /> Đang tải lên...
          </p>
        )}

        {panel === 'feelings' && (
          <div className="flex flex-wrap gap-1.5">
            {FEELINGS.map((f) => (
              <button
                key={f}
                type="button"
                onClick={() => {
                  setFeeling(feeling === f ? '' : f);
                  setPanel(null);
                }}
                className={`text-xs px-3 py-1 rounded-full ${feeling === f ? 'bg-amber-500 text-white' : 'bg-slate-100 hover:bg-slate-200'}`}
              >
                {f}
              </button>
            ))}
          </div>
        )}
        {panel === 'location' && (
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input autoFocus value={location} maxLength={200} onChange={(e) => setLocation(e.target.value)} placeholder="Bạn đang ở đâu?" aria-label="Vị trí" className="input pl-9" />
          </div>
        )}
        {poll && <PollEditor value={poll} onChange={setPoll} onRemove={() => setPoll(null)} />}
        {canAnnounce && groupId && !isEdit && (
          <label className="flex items-center gap-2 text-xs font-semibold text-amber-700 bg-amber-50 rounded-xl px-3 py-2 cursor-pointer">
            <input type="checkbox" checked={announcement} onChange={(e) => setAnnouncement(e.target.checked)} className="accent-amber-600" /> 📢 Đăng dưới dạng thông báo của nhóm (luôn đứng đầu)
          </label>
        )}
        {panel === 'topics' && (
          <div>
            <p className="text-xs text-slate-500 mb-2">Chọn tối đa 3 nhãn. Bỏ trống thì hệ thống tự gán theo nội dung bài.</p>
            <TopicPicker value={topics} onChange={setTopics} max={3} label="Nhãn chủ đề" />
          </div>
        )}
        {panel === 'tags' && <FriendPicker friends={friends} selectedIds={taggedIds} onToggle={(id) => setTaggedIds(toggleId(taggedIds, id))} />}

        {/* Mỗi bài chỉ có ảnh HOẶC video: đã có cái này thì khoá nút thêm cái kia */}
        <input ref={imageUpload.inputRef} type="file" accept="image/*" multiple className="hidden" onChange={imageUpload.onChange} />
        <input ref={videoUpload.inputRef} type="file" accept="video/*" className="hidden" onChange={videoUpload.onChange} />
        <div className="p-3 border border-slate-200 rounded-xl flex items-center justify-between">
          <span className="text-xs font-semibold text-slate-700">Thêm vào bài viết</span>
          <div className="flex gap-1">
            <button type="button" title="Ảnh" onClick={imageUpload.open} disabled={!!video} className="p-2 rounded-lg hover:bg-slate-100 text-emerald-600 disabled:opacity-40">
              <ImageIcon className="w-5 h-5" />
            </button>
            <button type="button" title="Video" onClick={videoUpload.open} disabled={images.length > 0 || !!video} className="p-2 rounded-lg hover:bg-slate-100 text-rose-500 disabled:opacity-40">
              <VideoIcon className="w-5 h-5" />
            </button>
            <button type="button" title="Cảm xúc" onClick={() => setPanel(panel === 'feelings' ? null : 'feelings')} className="p-2 rounded-lg hover:bg-slate-100 text-amber-500">
              <Smile className="w-5 h-5" />
            </button>
            <button type="button" title="Check-in" onClick={() => setPanel(panel === 'location' ? null : 'location')} className={`p-2 rounded-lg hover:bg-slate-100 text-rose-600 ${location ? 'bg-rose-50' : ''}`}>
              <MapPin className="w-5 h-5" />
            </button>
            {!isEdit && (
              <button type="button" title="Thăm dò ý kiến" aria-label="Thăm dò ý kiến" onClick={() => setPoll(poll ? null : emptyPoll())} className={`p-2 rounded-lg hover:bg-slate-100 text-sky-600 ${poll ? 'bg-sky-50' : ''}`}>
                <BarChart3 className="w-5 h-5" />
              </button>
            )}
            <button type="button" title="Nhãn chủ đề" onClick={() => setPanel(panel === 'topics' ? null : 'topics')} className={`p-2 rounded-lg hover:bg-slate-100 text-violet-600 ${topics.length ? 'bg-violet-50' : ''}`}>
              <Tag className="w-5 h-5" />
            </button>
            {!isEdit && !groupId && !pageId && (
              <button type="button" title="Gắn thẻ bạn bè" onClick={() => setPanel(panel === 'tags' ? null : 'tags')} className="p-2 rounded-lg hover:bg-slate-100 text-blue-600">
                <UserPlus className="w-5 h-5" />
              </button>
            )}
          </div>
        </div>

        <button type="submit" disabled={isEmpty || isUploading} className="btn-primary w-full sticky bottom-0">
          {texts.submit}
        </button>
      </form>
    </div>
  );
};
