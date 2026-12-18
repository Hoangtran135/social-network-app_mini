import React from 'react';

interface CountBadgeProps {
  count: number;
  className?: string;
}

/** Huy hiệu đếm số (thông báo, tin nhắn): bằng 0 thì không hiện; quá 99 thì hiện "99+". */
export const CountBadge: React.FC<CountBadgeProps> = ({ count, className = '' }) => {
  if (count <= 0) return null;
  const text = count > 99 ? '99+' : count;
  return (
    <span
      className={`min-w-5 h-5 px-1.5 bg-red-600 text-white text-[11px] font-semibold leading-none rounded-full flex items-center justify-center ${className}`}
    >
      {text}
    </span>
  );
};
