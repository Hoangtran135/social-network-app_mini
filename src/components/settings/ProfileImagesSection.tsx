import React from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { useFileUpload } from '../../hooks/useFileUpload';
import { AvatarFrame } from '../ui';

type Upload = ReturnType<typeof useFileUpload>;

interface PickImageButtonProps {
  upload: Upload;
  label: string;
  className?: string;
}

/** Nút chọn ảnh kèm ô chọn tệp ẩn; hiện vòng xoay khi đang upload. */
const PickImageButton: React.FC<PickImageButtonProps> = ({ upload, label, className = '' }) => (
  <>
    <input ref={upload.inputRef} type="file" accept="image/*" className="hidden" onChange={upload.onChange} />
    <button
      type="button"
      onClick={upload.open}
      disabled={upload.isUploading}
      className={`btn-secondary flex items-center justify-center gap-2 ${className}`}
    >
      {upload.isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />}
      {upload.isUploading ? 'Đang tải...' : label}
    </button>
  </>
);

interface ProfileImagesSectionProps {
  avatar: string;
  coverImage: string;
  frame: string;
  avatarUpload: Upload;
  coverUpload: Upload;
}

/** Khối "Ảnh bìa & ảnh đại diện": xem trước đúng như trang cá nhân (ảnh đại diện đè lên mép dưới ảnh bìa), kèm nút đổi ảnh. */
export const ProfileImagesSection: React.FC<ProfileImagesSectionProps> = ({ avatar, coverImage, frame, avatarUpload, coverUpload }) => (
  <div className="card rounded-2xl overflow-hidden">
    <h3 className="section-title px-5 sm:px-6 pt-5 pb-3">Ảnh bìa & ảnh đại diện</h3>
    <div className="relative">
      <div className="h-32 sm:h-44 bg-gradient-to-r from-blue-600 to-purple-600">
        {coverImage && <img src={coverImage} alt="Ảnh bìa" className="w-full h-full object-cover" />}
      </div>
      <PickImageButton
        upload={coverUpload}
        label="Đổi ảnh bìa"
        className="absolute top-3 right-3 !bg-black/55 hover:!bg-black/70 !text-white shadow"
      />
    </div>
    <div className="px-5 sm:px-6 pb-5 -mt-10 flex items-end gap-4 relative z-10">
      <AvatarFrame frame={frame} className="shadow-lg">
        <img
          src={avatar}
          alt="Ảnh đại diện"
          className="w-20 h-20 sm:w-24 sm:h-24 rounded-full object-cover border-4 border-white bg-slate-200 shrink-0"
        />
      </AvatarFrame>
      <PickImageButton upload={avatarUpload} label="Đổi ảnh đại diện" className="mb-1" />
    </div>
  </div>
);
