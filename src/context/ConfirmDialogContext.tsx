import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { AlertTriangle } from 'lucide-react';

// Hộp thoại xác nhận "Đồng ý / Huỷ" dùng chung, thay cho window.confirm() của trình duyệt.
// Cách dùng: const confirm = useConfirm(); if (await confirm('Xoá bài viết?')) { ...xoá... }

type ConfirmFn = (message: string) => Promise<boolean>;

const ConfirmDialogContext = createContext<ConfirmFn | null>(null);

interface ConfirmDialogProviderProps {
  children: React.ReactNode;
}

export const ConfirmDialogProvider: React.FC<ConfirmDialogProviderProps> = ({ children }) => {
  const [message, setMessage] = useState<string | null>(null);
  // Giữ hàm "resolve" của Promise đang chờ, để khi người dùng bấm nút thì trả kết quả true / false
  const resolveRef = useRef<(ok: boolean) => void>(() => {});

  const confirm: ConfirmFn = (text) => {
    resolveRef.current(false); // còn câu hỏi cũ chưa trả lời thì coi như Huỷ
    setMessage(text);
    return new Promise((resolve) => (resolveRef.current = resolve));
  };

  const close = (ok: boolean) => {
    resolveRef.current(ok);
    setMessage(null);
  };

  // Phím Esc = Huỷ. Nghe ở pha "capture" (chạy trước các trình nghe khác) rồi chặn lại, để hộp thoại nằm bên dưới không bị đóng theo.
  useEffect(() => {
    if (message === null) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      resolveRef.current(false);
      setMessage(null);
    };
    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [message]);

  return (
    <ConfirmDialogContext.Provider value={confirm}>
      {children}
      {message && (
        <div className="fixed inset-0 z-[60] bg-slate-900/60 flex items-center justify-center p-4" onClick={() => close(false)}>
          <div
            role="alertdialog"
            aria-modal="true"
            className="animate-pop bg-white rounded-2xl max-w-sm w-full p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 text-rose-600">
              <AlertTriangle className="w-5 h-5" />
              <h3 className="section-title">Xác nhận</h3>
            </div>
            <p className="mt-3 text-sm text-slate-600">{message}</p>
            <div className="flex gap-2 pt-5">
              <button onClick={() => close(false)} className="btn-secondary flex-1">
                Huỷ
              </button>
              <button onClick={() => close(true)} autoFocus className="btn-primary flex-1 bg-rose-600 hover:bg-rose-700">
                Đồng ý
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmDialogContext.Provider>
  );
};

// eslint-disable-next-line react-refresh/only-export-components -- hook dùng context đặt chung file với Provider cho dễ tìm
export function useConfirm() {
  return useContext(ConfirmDialogContext)!;
}
