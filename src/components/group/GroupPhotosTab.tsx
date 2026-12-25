import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Image, Lock } from 'lucide-react';
import { Group } from '../../types';
import { api } from '../../utils/api';
import { EmptyState, ErrorState, Skeleton } from '../ui';

interface GroupPhoto {
  url: string;
  postId: string;
}

interface GroupPhotosTabProps {
  group: Group;
}

/** Tab "Ảnh" của nhóm: lưới ảnh trong các bài đã duyệt (mới nhất trước). Bấm ảnh để mở bài viết chứa ảnh đó. */
export const GroupPhotosTab: React.FC<GroupPhotosTabProps> = ({ group }) => {
  const isLocked = group.privacy === 'private' && group.myStatus !== 'active';
  const [photos, setPhotos] = useState<GroupPhoto[] | null>(null);
  const [failed, setFailed] = useState(false);

  const load = async () => {
    setFailed(false);
    try {
      const data = await api.get<{ photos: GroupPhoto[] }>(`/groups/${group.id}/photos`);
      setPhotos(data.photos);
    } catch {
      setFailed(true);
    }
  };

  useEffect(() => {
    setPhotos(null);
    if (!isLocked) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi nhóm hoặc trạng thái thành viên
  }, [group.id, isLocked]);

  if (isLocked) {
    return <EmptyState icon={Lock} title="Đây là nhóm riêng tư" description="Hãy tham gia nhóm để xem ảnh của các thành viên." />;
  }
  if (failed) return <ErrorState title="Không tải được ảnh của nhóm" onRetry={load} />;
  if (photos === null) {
    return (
      <div className="grid grid-cols-3 gap-1.5" aria-label="Đang tải ảnh">
        {Array.from({ length: 6 }, (_, i) => (
          <Skeleton key={i} className="aspect-square rounded-lg" />
        ))}
      </div>
    );
  }
  if (photos.length === 0) {
    return <EmptyState icon={Image} title="Nhóm chưa có ảnh nào" description="Ảnh trong các bài viết của nhóm sẽ hiện ở đây." />;
  }

  return (
    <div className="card p-3">
      <h2 className="section-title mb-3">Ảnh của nhóm</h2>
      <ul className="grid grid-cols-3 sm:grid-cols-4 gap-1.5">
        {photos.map((photo, index) => (
          <li key={`${photo.postId}-${index}`}>
            <Link to={`/post/${photo.postId}`} aria-label={`Xem bài viết có ảnh ${index + 1}`} className="block">
              <img src={photo.url} alt="" loading="lazy" className="aspect-square w-full object-cover rounded-lg hover:opacity-90" />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
};
