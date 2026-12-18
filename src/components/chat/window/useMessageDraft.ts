import { useEffect, useRef, useState } from 'react';
import { useSocial } from '../../../context/SocialContext';
import { useFileUpload } from '../../../hooks/useFileUpload';
import { MessageAttachment } from '../../../types';
import { UploadResult } from '../../../utils/api';
import { fileSize } from '../../../utils/format';

const STOP_TYPING_AFTER_MS = 2500;

/**
 * Tin nhắn đang soạn của một cuộc trò chuyện: chữ, tệp đính kèm chờ gửi, và tín hiệu "đang gõ...".
 * - Báo "đang gõ" một lần khi bắt đầu gõ; báo "ngừng gõ" sau 2,5 giây không gõ, khi gửi, hoặc khi đóng cửa sổ.
 * - Tệp tải lên xong chỉ nằm trong danh sách chờ; bấm Gửi mới gửi kèm tin nhắn.
 */
export function useMessageDraft(conversationId: string) {
  const { sendMessage, sendTyping } = useSocial();
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const isTyping = useRef(false);
  const idleTimer = useRef<ReturnType<typeof setTimeout>>(undefined);

  const stopTyping = () => {
    clearTimeout(idleTimer.current);
    if (!isTyping.current) return;
    isTyping.current = false;
    sendTyping(conversationId, false);
  };

  const changeText = (value: string) => {
    setText(value);
    if (!value.trim()) {
      stopTyping();
      return;
    }
    if (!isTyping.current) {
      isTyping.current = true;
      sendTyping(conversationId, true);
    }
    clearTimeout(idleTimer.current);
    idleTimer.current = setTimeout(stopTyping, STOP_TYPING_AFTER_MS);
  };

  // Đóng cửa sổ chat → báo "ngừng gõ"
  // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ chạy một lần khi đóng cửa sổ
  useEffect(() => () => stopTyping(), []);

  // Server chỉ nhận ảnh và video; video được lưu với loại 'file'
  const addFiles = (type: 'image' | 'file') => (files: UploadResult[]) => {
    const added = files.map((file) => ({ type, url: file.url, name: file.name, size: fileSize(file.size) }));
    setAttachments((list) => [...list, ...added]);
  };
  const imageUpload = useFileUpload(addFiles('image'));
  const videoUpload = useFileUpload(addFiles('file'));

  const removeAttachment = (index: number) => setAttachments(attachments.filter((_, i) => i !== index));
  const isEmpty = !text.trim() && attachments.length === 0;

  /** Gửi tin. Trả về sau khi gửi xong; gửi lỗi thì trả lại nội dung vào ô nhập để không phải gõ lại. */
  const send = async () => {
    const content = text.trim();
    if (isEmpty) return;
    setText('');
    setAttachments([]);
    stopTyping();
    const sent = await sendMessage(conversationId, content, attachments.length > 0 ? attachments : undefined);
    if (sent) return;
    setText((current) => current || content);
    setAttachments((current) => (current.length > 0 ? current : attachments));
  };

  return { text, changeText, attachments, removeAttachment, imageUpload, videoUpload, isEmpty, send };
}

export type MessageDraft = ReturnType<typeof useMessageDraft>;
