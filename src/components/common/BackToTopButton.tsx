import React, { useEffect, useState } from 'react';
import { ArrowUp } from 'lucide-react';

// Nút "Lên đầu trang": chỉ hiện khi đã cuộn xuống quá SHOW_AFTER_PX, bấm thì cuộn mượt lên đầu trang.
// Đặt ở giữa phía dưới: toast nằm góc trái, cửa sổ chat nằm góc phải nên không đè lên nhau.

const SHOW_AFTER_PX = 600;

export const BackToTopButton: React.FC = () => {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > SHOW_AFTER_PX);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  return (
    <button
      type="button"
      aria-label="Lên đầu trang"
      title="Lên đầu trang"
      onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
      className="fixed left-1/2 -translate-x-1/2 bottom-20 sm:bottom-6 z-30 size-11 rounded-full bg-white text-slate-700 shadow-lg border border-slate-200 flex items-center justify-center hover:bg-slate-50"
    >
      <ArrowUp className="w-5 h-5" />
    </button>
  );
};
