import React from 'react';
import { BarChart3, Image as ImageIcon, MapPin, Smile, Tag, UserPlus, Video as VideoIcon } from 'lucide-react';

/** Các khung chọn mở được từ thanh công cụ. */
export type PostFormPanel = 'feelings' | 'tags' | 'location' | 'topics';

interface PostFormToolbarProps {
  panel: PostFormPanel | null;
  onTogglePanel: (panel: PostFormPanel) => void;
  onPickImages: () => void;
  onPickVideo: () => void;
  hasImages: boolean;
  hasVideo: boolean;
  hasLocation: boolean;
  hasTopics: boolean;
  /** Nút thăm dò ý kiến (chỉ khi đăng bài mới; sửa bài thì không truyền). */
  poll?: { isOn: boolean; toggle: () => void };
  /** Được gắn thẻ bạn bè (không có ở bài nhóm / Trang và khi sửa bài). */
  canTagFriends: boolean;
}

const TOOL_BUTTON = 'p-2 rounded-lg hover:bg-slate-100';

/**
 * Hàng nút "Thêm vào bài viết": ảnh, video, cảm xúc, check-in, thăm dò ý kiến, nhãn chủ đề, gắn thẻ bạn bè.
 * Mỗi bài chỉ có ảnh HOẶC video: đã có cái này thì khoá nút thêm cái kia.
 */
export const PostFormToolbar: React.FC<PostFormToolbarProps> = (props) => {
  const { onTogglePanel, onPickImages, onPickVideo, hasImages, hasVideo, hasLocation, hasTopics, poll, canTagFriends } = props;
  return (
    <div className="p-3 border border-slate-200 rounded-xl flex items-center justify-between">
      <span className="text-xs font-semibold text-slate-700">Thêm vào bài viết</span>
      <div className="flex gap-1">
        <button type="button" title="Ảnh" onClick={onPickImages} disabled={hasVideo} className={`${TOOL_BUTTON} text-emerald-600 disabled:opacity-40`}>
          <ImageIcon className="w-5 h-5" />
        </button>
        <button
          type="button"
          title="Video"
          onClick={onPickVideo}
          disabled={hasImages || hasVideo}
          className={`${TOOL_BUTTON} text-rose-500 disabled:opacity-40`}
        >
          <VideoIcon className="w-5 h-5" />
        </button>
        <button type="button" title="Cảm xúc" onClick={() => onTogglePanel('feelings')} className={`${TOOL_BUTTON} text-amber-500`}>
          <Smile className="w-5 h-5" />
        </button>
        <button
          type="button"
          title="Check-in"
          onClick={() => onTogglePanel('location')}
          className={`${TOOL_BUTTON} text-rose-600 ${hasLocation ? 'bg-rose-50' : ''}`}
        >
          <MapPin className="w-5 h-5" />
        </button>
        {poll && (
          <button
            type="button"
            title="Thăm dò ý kiến"
            aria-label="Thăm dò ý kiến"
            onClick={poll.toggle}
            className={`${TOOL_BUTTON} text-sky-600 ${poll.isOn ? 'bg-sky-50' : ''}`}
          >
            <BarChart3 className="w-5 h-5" />
          </button>
        )}
        <button
          type="button"
          title="Nhãn chủ đề"
          onClick={() => onTogglePanel('topics')}
          className={`${TOOL_BUTTON} text-violet-600 ${hasTopics ? 'bg-violet-50' : ''}`}
        >
          <Tag className="w-5 h-5" />
        </button>
        {canTagFriends && (
          <button type="button" title="Gắn thẻ bạn bè" onClick={() => onTogglePanel('tags')} className={`${TOOL_BUTTON} text-blue-600`}>
            <UserPlus className="w-5 h-5" />
          </button>
        )}
      </div>
    </div>
  );
};
