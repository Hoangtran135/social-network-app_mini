import React, { useState } from 'react';
import { Loader2, MapPin, X } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { Post, Privacy, User } from '../../types';
import { useFileUpload } from '../../hooks/useFileUpload';
import { useMention } from '../../hooks/useMention';
import { useEscapeKey } from '../../hooks/useEscapeKey';
import { toggleId } from '../../utils/toggleId';
import { PollDraft, cleanPoll, emptyPoll } from '../../utils/poll';
import { FriendPicker } from '../common/FriendPicker';
import { TopicPicker } from '../common/TopicPicker';
import { MentionSuggestions } from './MentionSuggestions';
import { PollEditor } from './PollParts';
import { fixedAudience, formTexts } from './form/formTexts';
import { usePostContent } from './form/usePostContent';
import { PostFormAuthor } from './form/PostFormAuthor';
import { MediaPreview } from './form/MediaPreview';
import { FeelingPicker } from './form/FeelingPicker';
import { PostFormPanel, PostFormToolbar } from './form/PostFormToolbar';

// Hộp thoại đăng bài MỚI hoặc SỬA bài (có truyền post = đang sửa bài đó).
// Gồm: nội dung (gõ @ để gắn thẻ, #hashtag tự thành liên kết), quyền riêng tư, ảnh HOẶC video, cảm xúc, check-in vị trí,
// thăm dò ý kiến, nhãn chủ đề, gắn thẻ bạn bè. Các phần con nằm trong thư mục form/.
// Bài mới trên tường của mình có bản nháp tự lưu (xem form/usePostContent.ts).
// Cách dùng: {open && <PostFormModal onClose={() => setOpen(false)} />}

/** Thuộc tính của hộp thoại. Thường chỉ truyền một trong: post (sửa bài), wallOwner, groupId hoặc pageId (đăng bài mới ở đâu). */
interface PostFormModalProps {
  post?: Post; // có → đang SỬA bài này
  wallOwner?: User; // đăng lên tường của người này
  groupId?: string; // đăng vào nhóm
  groupName?: string;
  pageId?: string; // đăng với tư cách Trang
  pageName?: string;
  canAnnounce?: boolean; // quản trị viên nhóm: được đánh dấu bài là thông báo
  onClose: () => void;
}

export const PostFormModal: React.FC<PostFormModalProps> = (props) => {
  const { post, wallOwner, groupId, groupName, pageId, pageName, canAnnounce = false, onClose } = props;
  const { createPost, createGroupPost, createPagePost, updatePost, friends } = useSocial();
  const { currentUser } = useAuth();
  const isEdit = !!post;
  const isWallPost = !isEdit && !wallOwner && !groupId && !pageId; // bài mới trên tường của chính mình
  const texts = formTexts({ isEdit, pageId, pageName, groupId, groupName, wallOwner });
  const audience = fixedAudience({ isPagePost: !!(pageId || post?.pageId), isGroupPost: !!(groupId || post?.groupId), isEdit });

  // Bản nháp chỉ dùng khi đăng bài mới lên tường của chính mình
  const draft = usePostContent(post?.content, isWallPost, currentUser ? currentUser.id : 'guest');
  const { content, setContent } = draft;
  const [privacy, setPrivacy] = useState<Privacy>(post?.privacy || 'public');
  const [feeling, setFeeling] = useState(post?.feeling || '');
  const [location, setLocation] = useState(post?.location || '');
  const [images, setImages] = useState<string[]>(post?.images || []);
  const [video, setVideo] = useState(post?.video || '');
  const [taggedIds, setTaggedIds] = useState<string[]>([]);
  const [topics, setTopics] = useState<string[]>(post?.topics || []); // nhãn chủ đề: để trống = hệ thống tự gán theo nội dung
  const [panel, setPanel] = useState<PostFormPanel | null>(null); // khung chọn đang mở bên dưới ô nội dung
  const [poll, setPoll] = useState<PollDraft | null>(null); // thăm dò ý kiến (chỉ khi đăng mới)
  const [announcement, setAnnouncement] = useState(false); // quản trị viên nhóm: đăng dưới dạng thông báo của nhóm
  const [isSaving, setIsSaving] = useState(false);
  const validPoll = cleanPoll(poll);

  const tagFriend = (friend: User) => setTaggedIds((ids) => (ids.includes(friend.id) ? ids : [...ids, friend.id]));
  const mention = useMention(content, setContent, friends, tagFriend);
  const imageUpload = useFileUpload((files) => setImages((list) => [...list, ...files.map((file) => file.url)]));
  const videoUpload = useFileUpload((files) => setVideo(files[0].url));

  useEscapeKey(onClose);

  const isUploading = imageUpload.isUploading || videoUpload.isUploading;
  const isEmpty = !content.trim() && images.length === 0 && !video && !validPoll && !post?.poll;
  const taggedUsers = friends.filter((friend) => taggedIds.includes(friend.id));
  const placeholder = wallOwner ? `Viết gì đó cho ${wallOwner.name}...` : 'Bạn đang nghĩ gì thế? (gõ @ để gắn thẻ bạn bè)';

  const togglePanel = (name: PostFormPanel) => setPanel(panel === name ? null : name);

  /** Gửi bài lên server. Kết quả rỗng = thất bại (đã có toast báo lỗi). */
  const sendPost = () => {
    const place = location.trim();
    // Sửa bài: gửi cả chuỗi rỗng để server GỠ video / cảm xúc / vị trí đã bỏ
    if (isEdit) return updatePost(post.id, { content, privacy, images, video, feeling, location: place, topics });

    // Đăng bài mới: mục nào để trống thì không gửi
    const data = {
      content,
      images,
      video: video || undefined,
      feeling: feeling || undefined,
      location: place || undefined,
      topics,
      poll: validPoll,
    };
    if (pageId) return createPagePost(pageId, data);
    if (groupId) return createGroupPost(groupId, { ...data, announcement: announcement || undefined });
    return createPost({ ...data, privacy, wallOwner, taggedUserIds: taggedIds });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isEmpty || isUploading || isSaving) return;
    setIsSaving(true);
    const ok = await sendPost();
    setIsSaving(false);
    if (!ok) return; // lỗi thì giữ nguyên hộp thoại, người dùng bấm lại là gửi tiếp được, không mất chữ và ảnh
    draft.clearDraft(); // đã đăng thì không cần bản nháp nữa
    onClose();
  };

  /** Bấm vào nền mờ bên ngoài hộp thoại thì đóng (bấm bên trong hộp thoại thì không). */
  const closeOnBackdrop = (e: React.MouseEvent) => {
    if (e.target === e.currentTarget) onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/60 flex items-end sm:items-center justify-center sm:p-4"
      onMouseDown={closeOnBackdrop}
    >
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

        <PostFormAuthor
          feeling={feeling}
          taggedUsers={taggedUsers}
          location={location}
          audience={audience}
          privacy={privacy}
          onChangePrivacy={setPrivacy}
        />

        {draft.showDraftNote && (
          <p className="flex items-center justify-between gap-2 text-xs text-slate-500 bg-slate-50 rounded-xl px-3 py-2">
            Đã khôi phục bản nháp bạn viết dở.
            <button type="button" onClick={draft.discardDraft} className="font-semibold text-rose-600 hover:underline">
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
            placeholder={placeholder}
            className="w-full text-sm resize-none focus:outline-none min-h-24"
          />
          <MentionSuggestions matches={mention.matches} onSelect={mention.select} />
        </div>

        <MediaPreview images={images} onChangeImages={setImages} video={video} onRemoveVideo={() => setVideo('')} isUploading={isUploading} />

        {/* Các khung chọn: chỉ một khung mở mỗi lúc */}
        {panel === 'feelings' && (
          <FeelingPicker
            value={feeling}
            onChange={(value) => {
              setFeeling(value);
              setPanel(null);
            }}
          />
        )}
        {panel === 'location' && (
          <div className="relative">
            <MapPin className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              autoFocus
              value={location}
              maxLength={200}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Bạn đang ở đâu?"
              aria-label="Vị trí"
              className="input pl-9"
            />
          </div>
        )}
        {poll && <PollEditor value={poll} onChange={setPoll} onRemove={() => setPoll(null)} />}
        {canAnnounce && groupId && !isEdit && (
          <label className="flex items-center gap-2 text-xs font-semibold text-amber-700 bg-amber-50 rounded-xl px-3 py-2 cursor-pointer">
            <input
              type="checkbox"
              checked={announcement}
              onChange={(e) => setAnnouncement(e.target.checked)}
              className="accent-amber-600"
            />{' '}
            📢 Đăng dưới dạng thông báo của nhóm (luôn đứng đầu)
          </label>
        )}
        {panel === 'topics' && (
          <div>
            <p className="text-xs text-slate-500 mb-2">Chọn tối đa 3 nhãn. Bỏ trống thì hệ thống tự gán theo nội dung bài.</p>
            <TopicPicker value={topics} onChange={setTopics} max={3} label="Nhãn chủ đề" />
          </div>
        )}
        {panel === 'tags' && (
          <FriendPicker friends={friends} selectedIds={taggedIds} onToggle={(id) => setTaggedIds(toggleId(taggedIds, id))} />
        )}

        <input ref={imageUpload.inputRef} type="file" accept="image/*" multiple className="hidden" onChange={imageUpload.onChange} />
        <input ref={videoUpload.inputRef} type="file" accept="video/*" className="hidden" onChange={videoUpload.onChange} />
        <PostFormToolbar
          panel={panel}
          onTogglePanel={togglePanel}
          onPickImages={imageUpload.open}
          onPickVideo={videoUpload.open}
          hasImages={images.length > 0}
          hasVideo={!!video}
          hasLocation={!!location}
          hasTopics={topics.length > 0}
          poll={!isEdit ? { isOn: !!poll, toggle: () => setPoll(poll ? null : emptyPoll()) } : undefined}
          canTagFriends={!isEdit && !groupId && !pageId}
        />

        <button type="submit" disabled={isEmpty || isUploading || isSaving} className="btn-primary w-full sticky bottom-0">
          {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
          {texts.submit}
        </button>
      </form>
    </div>
  );
};
