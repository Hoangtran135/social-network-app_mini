import React from 'react';
import { Camera, Loader2 } from 'lucide-react';
import { useFileUpload } from '../../hooks/useFileUpload';
import { SquareAvatar } from '../ui';

// Hàng chọn ảnh trong phần cài đặt nhóm / trang: ảnh đại diện hiện tại + nút đổi ảnh đại diện + nút đổi ảnh bìa.
// Chọn ảnh xong là tải lên server ngay, rồi báo đường dẫn ảnh mới qua onAvatarChange / onCoverChange.

type Upload = ReturnType<typeof useFileUpload>;

interface UploadButtonProps {
  upload: Upload;
  text: string;
}

/** Nút chọn ảnh: đang tải lên thì hiện vòng xoay và tạm khoá nút. */
const UploadButton: React.FC<UploadButtonProps> = ({ upload, text }) => (
  <>
    <input ref={upload.inputRef} type="file" accept="image/*" className="hidden" onChange={upload.onChange} />
    <button type="button" onClick={upload.open} disabled={upload.isUploading} className="btn-secondary btn-sm">
      {upload.isUploading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Camera className="w-4 h-4" />} {text}
    </button>
  </>
);

interface AvatarCoverPickerProps {
  name: string;
  avatar: string;
  avatarButtonText: string; // vd "Đổi ảnh nhóm"
  onAvatarChange: (url: string) => void;
  onCoverChange: (url: string) => void;
}

export const AvatarCoverPicker: React.FC<AvatarCoverPickerProps> = ({ name, avatar, avatarButtonText, onAvatarChange, onCoverChange }) => {
  const avatarUpload = useFileUpload((files) => onAvatarChange(files[0].url));
  const coverUpload = useFileUpload((files) => onCoverChange(files[0].url));
  return (
    <div className="flex flex-wrap items-center gap-3">
      <SquareAvatar item={{ name, avatar }} size="size-14" />
      <UploadButton upload={avatarUpload} text={avatarButtonText} />
      <UploadButton upload={coverUpload} text="Đổi ảnh bìa" />
    </div>
  );
};
