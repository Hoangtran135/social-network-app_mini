import React, { useState } from 'react';
import { Check, Image as ImageIcon, Loader2, Paperclip, Send, Smile, Video as VideoIcon, X } from 'lucide-react';
import { MessageDraft } from './useMessageDraft';
import { QUICK_EMOJIS, quoteText } from './chatHelpers';
import { VoiceRecordButton } from './VoiceRecordButton';

interface MessageInputProps {
  draft: MessageDraft;
  color: string;
}

interface ModeBarProps {
  draft: MessageDraft;
}

/** Thanh nhỏ phía trên ô nhập khi đang trả lời một tin hoặc đang sửa tin của mình, có nút X để thôi. */
const ModeBar: React.FC<ModeBarProps> = ({ draft }) => {
  const { replyTo, editing } = draft;
  if (!replyTo && !editing) return null;
  const title = replyTo ? `Đang trả lời ${replyTo.senderName}` : 'Đang sửa tin nhắn';
  return (
    <div className="px-3 py-1.5 border-t border-slate-200 bg-slate-50 flex items-center gap-2 text-[11px]">
      <div className="flex-1 min-w-0">
        <p className="font-semibold text-slate-700">{title}</p>
        {replyTo && <p className="text-slate-500 truncate">{quoteText(replyTo)}</p>}
      </div>
      <button
        type="button"
        aria-label={replyTo ? 'Thôi trả lời' : 'Thôi sửa'}
        onClick={draft.cancelMode}
        className="p-1 rounded-full text-slate-400 hover:bg-slate-200"
      >
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
};

/** Phần dưới cùng của cửa sổ chat: tệp chờ gửi, hàng emoji nhanh, ô nhập và các nút (đính kèm, emoji, ghi âm, gửi). */
export const MessageInput: React.FC<MessageInputProps> = ({ draft, color }) => {
  const [panel, setPanel] = useState<'emoji' | 'attach' | null>(null);
  const { imageUpload, videoUpload, editing } = draft;
  const isUploading = imageUpload.isUploading || videoUpload.isUploading;

  const togglePanel = (name: 'emoji' | 'attach') => setPanel(panel === name ? null : name);
  const pickFile = (upload: { open: () => void }) => {
    setPanel(null);
    upload.open();
  };
  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    setPanel(null);
    draft.send();
  };

  return (
    <>
      {draft.attachments.length > 0 && (
        <div className="px-2.5 py-1.5 bg-slate-100 flex gap-1.5 overflow-x-auto">
          {draft.attachments.map((attachment, index) => (
            <div key={attachment.url} className="relative shrink-0 bg-white p-1 rounded-lg border border-slate-300">
              {attachment.type === 'image' ? (
                <img src={attachment.url} alt="" className="w-9 h-9 rounded-md object-cover" />
              ) : (
                <VideoIcon className="w-9 h-9 text-blue-600" />
              )}
              <button
                aria-label="Bỏ tệp đính kèm"
                onClick={() => draft.removeAttachment(index)}
                className="absolute -top-1 -right-1 p-0.5 rounded-full bg-slate-700 text-white"
              >
                <X className="w-2.5 h-2.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      {panel === 'emoji' && (
        <div className="px-2.5 py-1.5 bg-white border-t border-slate-200 flex gap-1.5">
          {QUICK_EMOJIS.map((emoji) => (
            <button key={emoji} onClick={() => draft.changeText(draft.text + emoji)} className="p-1 text-base hover:scale-125 transition-transform">
              {emoji}
            </button>
          ))}
        </div>
      )}
      <ModeBar draft={draft} />

      <form
        onSubmit={submit}
        className="relative p-2 pb-[max(0.5rem,env(safe-area-inset-bottom))] border-t border-slate-200 flex items-center gap-1 shrink-0"
      >
        <input ref={imageUpload.inputRef} type="file" accept="image/*" className="hidden" onChange={imageUpload.onChange} />
        <input ref={videoUpload.inputRef} type="file" accept="video/*" className="hidden" onChange={videoUpload.onChange} />
        {!editing && (
          <div className="relative">
            <button type="button" aria-label="Đính kèm" onClick={() => togglePanel('attach')} className="p-2 rounded-lg text-slate-500 hover:text-blue-600">
              {isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Paperclip className="w-4 h-4" />}
            </button>
            {panel === 'attach' && (
              <div className="absolute bottom-9 left-0 w-36 bg-white rounded-xl shadow-xl border border-slate-200 p-1.5 z-30 text-[11px] font-semibold">
                <button type="button" onClick={() => pickFile(imageUpload)} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-blue-50">
                  <ImageIcon className="w-3.5 h-3.5 text-emerald-500" /> Hình ảnh
                </button>
                <button type="button" onClick={() => pickFile(videoUpload)} className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg hover:bg-blue-50">
                  <VideoIcon className="w-3.5 h-3.5 text-blue-500" /> Video
                </button>
              </div>
            )}
          </div>
        )}
        <button type="button" aria-label="Emoji" onClick={() => togglePanel('emoji')} className="p-2 rounded-lg text-slate-500 hover:text-blue-600">
          <Smile className="w-4 h-4" />
        </button>
        <input
          value={draft.text}
          onChange={(e) => draft.changeText(e.target.value)}
          placeholder={editing ? 'Sửa tin nhắn...' : 'Nhập tin nhắn...'}
          className="flex-1 min-w-0 px-3 py-2 text-xs bg-slate-100 rounded-full focus:outline-none focus:bg-white focus:ring-1 focus:ring-blue-500"
        />
        {!editing && <VoiceRecordButton onRecorded={draft.sendVoice} />}
        <button
          type="submit"
          aria-label={editing ? 'Lưu tin nhắn đã sửa' : 'Gửi'}
          disabled={draft.isEmpty}
          style={{ backgroundColor: color }}
          className="p-2.5 rounded-full shrink-0 text-white disabled:opacity-40"
        >
          {editing ? <Check className="w-3.5 h-3.5" /> : <Send className="w-3.5 h-3.5" />}
        </button>
      </form>
    </>
  );
};
