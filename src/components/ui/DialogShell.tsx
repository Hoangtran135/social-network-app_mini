import React from 'react';
import { X } from 'lucide-react';

interface DialogShellProps {
  label: string; // tên hộp thoại cho trình đọc màn hình
  title: string;
  onClose: () => void;
  size?: 'sm' | 'md';
  scroll?: boolean; // nội dung dài thì cuộn bên trong hộp thoại
  children: React.ReactNode;
}

/** Khung chung: nền mờ (bấm ra ngoài để đóng) + thẻ trắng có tiêu đề và nút đóng. */
export const DialogShell: React.FC<DialogShellProps> = ({ label, title, onClose, size = 'md', scroll = false, children }) => {
  const width = size === 'sm' ? 'max-w-sm' : 'max-w-md';
  const scrollStyle = scroll ? 'max-h-[80dvh] flex flex-col' : '';
  return (
    <div className="fixed inset-0 z-50 bg-slate-900/60 flex items-center justify-center p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className={`animate-pop bg-white rounded-2xl w-full p-5 ${width} ${scrollStyle}`}
        // Bấm bên trong thẻ trắng thì không tính là bấm ra nền mờ (không đóng)
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <h3 className="section-title">{title}</h3>
          <button onClick={onClose} aria-label="Đóng" className="p-1.5 rounded-full hover:bg-slate-100 text-slate-400">
            <X className="w-5 h-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
};
