import React, { useState } from 'react';
import { X } from 'lucide-react';
import { Post, User } from '../../types';
import { timeAgo } from '../../utils/format';
import { DialogShell } from '../ui';

// Các hộp thoại của thẻ bài viết (PostCard): gửi cho bạn bè, chia sẻ kèm lời bình, báo cáo (bài trong nhóm), lịch sử chỉnh sửa, xem ảnh lớn.
// Mỗi hộp thoại tự giữ ô nhập của nó; PostCard chỉ quyết định khi nào mở / đóng và làm gì khi người dùng xác nhận.

/** Chạy việc gửi của hộp thoại; trong lúc chờ server thì `isSending` = true để khoá nút (bấm đúp không gửi hai lần). */
function useSending() {
  const [isSending, setIsSending] = useState(false);
  const send = async (action: () => Promise<unknown>) => {
    setIsSending(true);
    await action();
    setIsSending(false);
  };
  return { isSending, send };
}

interface SendToFriendDialogProps {
  friends: User[];
  onPick: (friendId: string) => void;
  onClose: () => void;
}

/** Chọn một người bạn để gửi bài viết qua tin nhắn. */
export const SendToFriendDialog: React.FC<SendToFriendDialogProps> = ({ friends, onPick, onClose }) => (
  <DialogShell label="Gửi bài viết cho bạn bè" title="Gửi bài viết cho bạn bè" size="sm" scroll onClose={onClose}>
    <div className="overflow-y-auto -mx-1 px-1">
      {friends.length === 0 && <p className="py-6 text-center text-xs text-slate-400">Bạn chưa có bạn bè nào để gửi.</p>}
      {friends.map((f) => (
        <button key={f.id} onClick={() => onPick(f.id)} className="w-full flex items-center gap-3 p-2.5 hover:bg-blue-50 rounded-xl text-left">
          <img src={f.avatar} alt="" className="w-9 h-9 rounded-full object-cover shrink-0" />
          <span className="text-xs font-semibold text-slate-700 truncate">{f.name}</span>
        </button>
      ))}
    </div>
  </DialogShell>
);

interface ShareDialogProps {
  post: Post;
  onShare: (message: string | undefined) => Promise<unknown>;
  onClose: () => void;
}

/** Chia sẻ bài lên trang cá nhân, kèm lời bình tuỳ chọn và bản xem trước bài gốc. onShare nhận lời bình đã cắt khoảng trắng (hoặc undefined nếu để trống). */
export const ShareDialog: React.FC<ShareDialogProps> = ({ post, onShare, onClose }) => {
  const [message, setMessage] = useState('');
  const { isSending, send } = useSending();
  return (
    <DialogShell label="Chia sẻ bài viết" title="Chia sẻ lên trang cá nhân" onClose={onClose}>
      <textarea
        autoFocus
        rows={3}
        maxLength={2000}
        value={message}
        onChange={(e) => setMessage(e.target.value)}
        placeholder="Hãy nói gì đó về nội dung này... (không bắt buộc)"
        className="input resize-none"
      />
      <div className="mt-3 p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs text-slate-600">
        <b className="text-slate-800">{post.pageId ? post.pageName : post.author.name}</b>
        <p className="line-clamp-3 break-words whitespace-pre-line">{post.content}</p>
      </div>
      <button onClick={() => send(() => onShare(message.trim() || undefined))} disabled={isSending} className="btn-primary w-full mt-3">
        Chia sẻ ngay
      </button>
    </DialogShell>
  );
};

interface ReportDialogProps {
  onSubmit: (reason: string) => Promise<unknown>;
  onClose: () => void;
}

/** Báo cáo một bài trong nhóm cho quản trị viên (lý do tuỳ chọn). */
export const ReportDialog: React.FC<ReportDialogProps> = ({ onSubmit, onClose }) => {
  const [reason, setReason] = useState('');
  const { isSending, send } = useSending();
  return (
    <DialogShell label="Báo cáo bài viết" title="Báo cáo bài viết" onClose={onClose}>
      <p className="text-xs text-slate-500 mb-2">Báo cáo sẽ được gửi riêng cho quản trị viên nhóm.</p>
      <textarea
        autoFocus
        rows={3}
        maxLength={300}
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        placeholder="Lý do báo cáo (không bắt buộc)"
        aria-label="Lý do báo cáo"
        className="input resize-none"
      />
      <button onClick={() => send(() => onSubmit(reason.trim()))} disabled={isSending} className="btn-primary w-full mt-3">
        Gửi báo cáo
      </button>
    </DialogShell>
  );
};

interface EditHistoryDialogProps {
  post: Post;
  onClose: () => void;
}

/** Các phiên bản nội dung của bài: hiện tại ở trên, rồi từ mới tới cũ. */
export const EditHistoryDialog: React.FC<EditHistoryDialogProps> = ({ post, onClose }) => (
  <DialogShell label="Lịch sử chỉnh sửa" title="Lịch sử chỉnh sửa" scroll onClose={onClose}>
    <div className="overflow-y-auto space-y-3 text-sm">
      <div className="p-3 rounded-xl bg-blue-50 border border-blue-100">
        <p className="text-[11px] font-semibold text-blue-600 mb-1">Phiên bản hiện tại · {timeAgo(post.updatedAt)}</p>
        <p className="whitespace-pre-line break-words text-slate-800">{post.content || '(không có nội dung chữ)'}</p>
      </div>
      {!post.editHistory?.length && (
        <p className="text-xs text-slate-500 text-center py-2">
          Bài viết này không có phiên bản nội dung cũ (chỉ đổi ảnh, quyền riêng tư hoặc cảm xúc).
        </p>
      )}
      {[...(post.editHistory || [])].reverse().map((version, i) => (
        <div key={i} className="p-3 rounded-xl bg-slate-50 border border-slate-200">
          <p className="text-[11px] font-semibold text-slate-500 mb-1">Phiên bản cũ · bị thay thế {timeAgo(version.editedAt)}</p>
          <p className="whitespace-pre-line break-words text-slate-700">{version.content || '(không có nội dung chữ)'}</p>
        </div>
      ))}
    </div>
  </DialogShell>
);

interface WhyDialogProps {
  reasons: string[];
  onClose: () => void;
}

/** "Vì sao tôi thấy bài này?": các lý do bảng tin chọn bài này cho mình (bạn bè, trang / nhóm đang theo dõi, chủ đề quan tâm...). */
export const WhyDialog: React.FC<WhyDialogProps> = ({ reasons, onClose }) => (
  <DialogShell label="Vì sao tôi thấy bài này?" title="Vì sao tôi thấy bài này?" onClose={onClose}>
    <ul aria-label="Lý do bài hiện ở đây" className="space-y-2 text-sm text-slate-700">
      {reasons.map((reason) => (
        <li key={reason} className="flex items-start gap-2">
          <span aria-hidden="true" className="mt-1.5 w-1.5 h-1.5 rounded-full bg-blue-500 shrink-0" />
          {reason}
        </li>
      ))}
    </ul>
    <p className="mt-4 text-xs text-slate-500">
      Bảng tin trộn bài của bạn bè, người và trang bạn theo dõi, nhóm bạn tham gia và chủ đề bạn quan tâm. Không muốn thấy kiểu bài này? Chọn
      &quot;Ẩn bài viết&quot; hoặc &quot;Không quan tâm&quot; trong menu.
    </p>
  </DialogShell>
);

interface ImagePreviewProps {
  src: string;
  onClose: () => void;
}

/** Xem ảnh lớn toàn màn hình (bấm bất kỳ đâu để đóng). */
export const ImagePreview: React.FC<ImagePreviewProps> = ({ src, onClose }) => (
  <div onClick={onClose} className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4 cursor-zoom-out">
    <button onClick={onClose} aria-label="Đóng ảnh" className="absolute top-4 right-4 p-2.5 rounded-full bg-white/10 hover:bg-white/20 text-white">
      <X className="w-6 h-6" />
    </button>
    <img src={src} alt="" className="max-h-[90dvh] max-w-[95vw] object-contain rounded-xl" />
  </div>
);
