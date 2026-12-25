import React, { useEffect, useRef, useState } from 'react';
import { Loader2, Mic, Send, X } from 'lucide-react';
import { useSocial } from '../../../context/SocialContext';
import { uploadFile, UploadResult } from '../../../utils/api';
import { errorText } from '../../../utils/errorText';

const MAX_SECONDS = 60; // ghi tối đa 1 phút thì tự dừng và gửi

interface VoiceRecordButtonProps {
  onRecorded: (voice: UploadResult) => void;
}

/** "0:07" từ số giây. */
function clock(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

/**
 * Nút micro: bấm để ghi âm (trình duyệt hỏi quyền dùng micro). Trong lúc ghi, một thanh đỏ phủ lên ô nhập,
 * có đồng hồ đếm giây, nút Huỷ và nút Gửi. Bấm Gửi (hoặc đủ 1 phút) thì tải tệp lên rồi gửi ngay.
 */
export const VoiceRecordButton: React.FC<VoiceRecordButtonProps> = ({ onRecorded }) => {
  const { showToast } = useSocial();
  const [status, setStatus] = useState<'idle' | 'recording' | 'uploading'>('idle');
  const [seconds, setSeconds] = useState(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const cancelledRef = useRef(false);

  // Đang ghi thì đếm giây; đủ thời gian tối đa thì tự dừng
  useEffect(() => {
    if (status !== 'recording') return;
    const timer = setInterval(() => setSeconds((value) => value + 1), 1000);
    return () => clearInterval(timer);
  }, [status]);
  useEffect(() => {
    if (seconds >= MAX_SECONDS) recorderRef.current?.stop();
  }, [seconds]);

  // Đóng cửa sổ chat khi đang ghi → huỷ bản ghi, tắt micro
  useEffect(
    () => () => {
      cancelledRef.current = true;
      if (recorderRef.current?.state === 'recording') recorderRef.current.stop();
    },
    []
  );

  /** Ghi xong: tắt micro, tải tệp lên rồi báo cho ô nhập để gửi. */
  const finish = async (chunks: Blob[], mimeType: string, stream: MediaStream) => {
    stream.getTracks().forEach((track) => track.stop());
    recorderRef.current = null;
    if (cancelledRef.current) {
      setStatus('idle');
      return;
    }
    setStatus('uploading');
    const type = mimeType || 'audio/webm';
    const file = new File(chunks, `Ghi âm ${new Date().toLocaleTimeString('vi-VN')}.webm`, { type });
    try {
      onRecorded(await uploadFile(file));
    } catch (error) {
      showToast(errorText(error, 'Không gửi được ghi âm, vui lòng thử lại.'), 'error');
    }
    setStatus('idle');
  };

  const start = async () => {
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      showToast('Trình duyệt này không hỗ trợ ghi âm.', 'error');
      return;
    }
    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch {
      showToast('Không dùng được micro. Hãy cho phép trang web truy cập micro rồi thử lại.', 'error');
      return;
    }
    const recorder = new MediaRecorder(stream);
    const chunks: Blob[] = [];
    recorder.ondataavailable = (event) => chunks.push(event.data);
    recorder.onstop = () => finish(chunks, recorder.mimeType, stream);
    recorderRef.current = recorder;
    cancelledRef.current = false;
    setSeconds(0);
    setStatus('recording');
    recorder.start();
  };

  const stop = (cancel: boolean) => {
    cancelledRef.current = cancel;
    recorderRef.current?.stop();
  };

  if (status === 'idle') {
    return (
      <button type="button" aria-label="Ghi âm" onClick={start} className="p-2 rounded-lg text-slate-500 hover:text-blue-600">
        <Mic className="w-4 h-4" />
      </button>
    );
  }

  // Thanh ghi âm phủ lên cả hàng ô nhập (form cha có class relative)
  return (
    <div role="status" className="absolute inset-0 z-10 flex items-center gap-2 px-2 bg-white">
      <button type="button" aria-label="Huỷ ghi âm" onClick={() => stop(true)} disabled={status === 'uploading'} className="p-2 rounded-full text-slate-500 hover:bg-slate-100">
        <X className="w-4 h-4" />
      </button>
      <div className="flex-1 flex items-center gap-2 px-3 py-2 rounded-full bg-rose-50 text-rose-600 text-xs font-semibold">
        <span aria-hidden="true" className="w-2 h-2 rounded-full bg-rose-500 animate-pulse" />
        {status === 'recording' ? `Đang ghi âm ${clock(seconds)}` : 'Đang gửi ghi âm...'}
      </div>
      <button
        type="button"
        aria-label="Gửi ghi âm"
        onClick={() => stop(false)}
        disabled={status === 'uploading'}
        className="p-2.5 rounded-full bg-rose-500 text-white disabled:opacity-60"
      >
        {status === 'uploading' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Send className="w-3.5 h-3.5" />}
      </button>
    </div>
  );
};
