import React from 'react';
import { Image as ImageIcon, Smile, CirclePlus } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';

// Ô "Bạn đang nghĩ gì?" ở đầu bảng tin / trang cá nhân. Chỉ là nút giả làm ô nhập — bấm vào thì mở hộp thoại đăng bài.

interface CreatePostBoxProps {
  onClick: () => void;
  placeholder?: string;
  onCreateStory?: () => void;
}

/** onCreateStory: có thì thêm nút "Tạo tin" (bảng tin dùng khi chưa có tin nào để khỏi phải có thêm một thẻ riêng). */
export const CreatePostBox: React.FC<CreatePostBoxProps> = ({ onClick, placeholder, onCreateStory }) => {
  const { currentUser } = useAuth();
  return (
    <div className="card p-4 mb-4">
      <div className="flex items-center gap-3">
        <img src={currentUser?.avatar} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" />
        <button
          onClick={onClick}
          className="flex-1 min-w-0 text-left px-4 min-h-10 bg-slate-100 hover:bg-slate-200 rounded-full text-slate-500 text-sm truncate transition-colors"
        >
          {placeholder || `${currentUser?.name} ơi, bạn đang nghĩ gì thế?`}
        </button>
      </div>
      <div className="flex pt-3 mt-3 border-t border-slate-100 text-slate-600 text-xs sm:text-sm font-semibold">
        <button onClick={onClick} className="flex-1 flex items-center justify-center gap-2 min-h-10 rounded-xl hover:bg-slate-100 transition-colors">
          <ImageIcon className="w-5 h-5 text-emerald-500" /> Ảnh / Video
        </button>
        <button onClick={onClick} className="flex-1 flex items-center justify-center gap-2 min-h-10 rounded-xl hover:bg-slate-100 transition-colors">
          <Smile className="w-5 h-5 text-amber-500" />
          <span>
            Cảm xúc<span className="hidden sm:inline"> / Hoạt động</span>
          </span>
        </button>
        {onCreateStory && (
          <button onClick={onCreateStory} className="flex-1 flex items-center justify-center gap-2 min-h-10 rounded-xl hover:bg-slate-100 transition-colors">
            <CirclePlus className="w-5 h-5 text-rose-500" /> Tạo tin
          </button>
        )}
      </div>
    </div>
  );
};
