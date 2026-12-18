import React from 'react';
import { frameClass } from '../../utils/avatarFrames';

interface AvatarProps {
  src?: string;
  size?: string;
  online?: boolean;
  className?: string;
}

/** Ảnh đại diện tròn; online = true thì có chấm xanh ở góc. */
export const Avatar: React.FC<AvatarProps> = ({
  src,
  size = 'w-10 h-10',
  online,
  className = '',
}) => (
  <div className={`relative shrink-0 ${size}`}>
    <img
      src={src}
      alt=""
      loading="lazy"
      className={`w-full h-full rounded-full object-cover bg-slate-200 border border-slate-200 ${className}`}
    />
    {online && <span className="w-3 h-3 rounded-full bg-emerald-500 border-2 border-white absolute -bottom-0.5 -right-0.5" />}
  </div>
);

interface AvatarFrameProps {
  frame?: string;
  className?: string;
  children: React.ReactNode;
}

/** Khung quanh ảnh đại diện (vòng màu / dải màu). Không có khung thì trả nguyên ảnh, không thêm thẻ nào. */
export const AvatarFrame: React.FC<AvatarFrameProps> = ({
  frame,
  className = '',
  children,
}) => {
  const frameStyle = frameClass(frame);
  if (!frameStyle) return <>{children}</>;
  return (
    <div data-frame={frame} className={`rounded-full p-[3px] shrink-0 ${frameStyle} ${className}`}>
      {children}
    </div>
  );
};

interface SquareAvatarProps {
  item: { name: string; avatar?: string };
  size?: string;
  className?: string;
}

/** Ảnh vuông bo góc của một nhóm hoặc trang: có ảnh thì hiện ảnh, không thì ô màu kèm chữ cái đầu của tên. */
export const SquareAvatar: React.FC<SquareAvatarProps> = ({
  item,
  size = 'size-12',
  className = '',
}) => {
  if (item.avatar) {
    return (
      <img src={item.avatar} alt="" loading="lazy" className={`${size} rounded-xl object-cover bg-slate-200 shrink-0 ${className}`} />
    );
  }
  const firstLetter = item.name.trim().charAt(0).toUpperCase();
  return (
    <div
      aria-hidden="true"
      className={`${size} rounded-xl bg-gradient-to-br from-blue-600 to-violet-600 text-white font-bold flex items-center justify-center shrink-0 ${className}`}
    >
      {firstLetter}
    </div>
  );
};
