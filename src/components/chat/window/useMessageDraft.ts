import { useEffect, useRef, useState } from 'react';
import { useSocial } from '../../../context/SocialContext';
import { useFileUpload } from '../../../hooks/useFileUpload';
import { Message, MessageAttachment } from '../../../types';
import { UploadResult } from '../../../utils/api';
import { fileSize } from '../../../utils/format';

const STOP_TYPING_AFTER_MS = 2500;

/**
 * Tin nhắn đang soạn của một cuộc trò chuyện: chữ, tệp đính kèm chờ gửi, và tín hiệu "đang gõ...".
 * - Báo "đang gõ" một lần khi bắt đầu gõ; báo "ngừng gõ" sau 2,5 giây không gõ, khi gửi, hoặc khi đóng cửa sổ.
 * - Tệp tải lên xong chỉ nằm trong danh sách chờ; bấm Gửi mới gửi kèm tin nhắn.
 * - Đang trả lời một tin (replyTo): tin gửi đi kèm trích dẫn tin đó. Đang sửa một tin (editing): bấm Gửi = lưu nội dung mới.
 */
export function useMessageDraft(conversationId: string) {
  const { sendMessage, editMessage, sendTyping } = useSocial();
  const [text, setText] = useState('');
  const [attachments, setAttachments] = useState<MessageAttachment[]>([]);
  const [replyTo, setReplyTo] = useState<Message | null>(null);
  const [editing, setEditing] = useState<Message | null>(null);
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

  /** Bắt đầu trả lời một tin (bỏ chế độ sửa nếu đang sửa). */
  const startReply = (message: Message) => {
    setEditing(null);
    setReplyTo(message);
  };

  /** Bắt đầu sửa một tin của mình: đưa nội dung cũ vào ô nhập. */
  const startEdit = (message: Message) => {
    setReplyTo(null);
    setEditing(message);
    setText(message.content);
  };

  /** Thôi trả lời / thôi sửa. Thôi sửa thì xoá nội dung cũ khỏi ô nhập. */
  const cancelMode = () => {
    if (editing) setText('');
    setEditing(null);
    setReplyTo(null);
  };

  /** Lưu nội dung mới của tin đang sửa. Lỗi thì giữ nguyên để sửa tiếp. */
  const saveEdit = async (message: Message, content: string) => {
    if (!content) return;
    if (content === message.content) {
      cancelMode();
      return;
    }
    if (await editMessage(conversationId, message.id, content)) {
      setEditing(null);
      setText('');
    }
  };

  /** Gửi tin. Trả về sau khi gửi xong; gửi lỗi thì trả lại nội dung vào ô nhập để không phải gõ lại. */
  const send = async () => {
    const content = text.trim();
    if (editing) {
      await saveEdit(editing, content);
      return;
    }
    if (isEmpty) return;
    const repliedId = replyTo?.id;
    setText('');
    setAttachments([]);
    setReplyTo(null);
    stopTyping();
    const sent = await sendMessage(conversationId, content, attachments.length > 0 ? attachments : undefined, repliedId);
    if (sent) return;
    setText((current) => current || content);
    setAttachments((current) => (current.length > 0 ? current : attachments));
  };

  /** Gửi ngay một tin chỉ có tệp ghi âm (ghi xong là gửi, giống Messenger). */
  const sendVoice = (voice: UploadResult) => {
    const attachment: MessageAttachment = { type: 'audio', url: voice.url, name: voice.name, size: fileSize(voice.size) };
    sendMessage(conversationId, '', [attachment], replyTo?.id);
    setReplyTo(null);
  };

  return {
    text,
    changeText,
    attachments,
    removeAttachment,
    imageUpload,
    videoUpload,
    isEmpty,
    send,
    sendVoice,
    replyTo,
    editing,
    startReply,
    startEdit,
    cancelMode,
  };
}

export type MessageDraft = ReturnType<typeof useMessageDraft>;
