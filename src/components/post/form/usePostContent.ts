import { useEffect, useState } from 'react';
import { clearPostDraft, loadPostDraft, savePostDraft } from '../../../utils/postDraft';

/**
 * Nội dung chữ của bài đang soạn, kèm bản nháp tự lưu (lưu trong trình duyệt, xem utils/postDraft.ts).
 * - initialContent: nội dung cũ khi sửa bài.
 * - draftEnabled: chỉ bật khi đăng bài mới lên tường của chính mình. Lúc mở hộp thoại mà có bản nháp
 *   thì điền sẵn bản nháp và hiện dòng "Đã khôi phục bản nháp...".
 */
export function usePostContent(initialContent: string | undefined, draftEnabled: boolean, userId: string) {
  // Đọc bản nháp MỘT lần lúc mở hộp thoại (hàm trong useState chỉ chạy ở lần render đầu)
  const [savedDraft] = useState(() => (draftEnabled ? loadPostDraft(userId) : ''));
  const [content, setContent] = useState(initialContent || savedDraft);
  const [showDraftNote, setShowDraftNote] = useState(savedDraft !== '');

  // Mỗi lần nội dung đổi thì lưu lại bản nháp
  useEffect(() => {
    if (draftEnabled) savePostDraft(userId, content);
  }, [draftEnabled, userId, content]);

  /** Bấm "Bỏ bản nháp": xoá bản nháp và làm trống ô nội dung. */
  const discardDraft = () => {
    clearPostDraft(userId);
    setContent('');
    setShowDraftNote(false);
  };

  /** Đăng bài xong thì xoá bản nháp. */
  const clearDraft = () => {
    if (draftEnabled) clearPostDraft(userId);
  };

  return { content, setContent, showDraftNote, discardDraft, clearDraft };
}
