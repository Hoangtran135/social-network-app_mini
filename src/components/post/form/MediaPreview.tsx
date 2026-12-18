import React from 'react';
import { Loader2, Trash2 } from 'lucide-react';

interface MediaPreviewProps {
  images: string[];
  onChangeImages: (images: string[]) => void;
  video: string;
  onRemoveVideo: () => void;
  isUploading: boolean;
}

/** Ảnh / video đã chọn cho bài (mỗi cái có nút bỏ) và dòng "Đang tải lên..." khi tệp đang được gửi lên server. */
export const MediaPreview: React.FC<MediaPreviewProps> = ({ images, onChangeImages, video, onRemoveVideo, isUploading }) => {
  const removeImage = (index: number) => onChangeImages(images.filter((_, i) => i !== index));
  return (
    <>
      {images.length > 0 && (
        <div className="grid grid-cols-3 gap-2">
          {images.map((image, index) => (
            <div key={image} className="relative aspect-square rounded-lg overflow-hidden">
              <img src={image} alt="" className="w-full h-full object-cover" />
              <button
                type="button"
                aria-label="Bỏ ảnh"
                onClick={() => removeImage(index)}
                className="absolute top-1 right-1 p-1 bg-slate-900/80 text-white rounded-full"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
      {video && (
        <div className="relative">
          <video src={video} controls className="w-full max-h-64 rounded-xl bg-black" />
          <button
            type="button"
            aria-label="Bỏ video"
            onClick={onRemoveVideo}
            className="absolute top-2 right-2 p-1.5 bg-slate-900/80 text-white rounded-full"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
      {isUploading && (
        <p className="flex items-center gap-2 text-xs text-slate-500">
          <Loader2 className="w-4 h-4 animate-spin" /> Đang tải lên...
        </p>
      )}
    </>
  );
};
