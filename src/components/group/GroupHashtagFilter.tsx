import React, { useEffect, useState } from 'react';
import { Hash } from 'lucide-react';
import { api } from '../../utils/api';
import { ChipButton } from '../ui';

interface HashtagCount {
  tag: string;
  count: number;
}

interface GroupHashtagFilterProps {
  groupId: string;
  value: string; // hashtag đang lọc ('' = tất cả)
  onChange: (tag: string) => void;
}

/** Hàng nút hashtag hay dùng trong nhóm: bấm để chỉ xem bài có hashtag đó, bấm lại (hoặc "Tất cả") để bỏ lọc. */
export const GroupHashtagFilter: React.FC<GroupHashtagFilterProps> = ({ groupId, value, onChange }) => {
  const [tags, setTags] = useState<HashtagCount[]>([]);

  useEffect(() => {
    let stale = false; // đổi sang nhóm khác trước khi kết quả về thì bỏ kết quả cũ
    const load = async () => {
      try {
        const data = await api.get<{ hashtags: HashtagCount[] }>(`/groups/${groupId}/hashtags`);
        if (!stale) setTags(data.hashtags);
      } catch {
        if (!stale) setTags([]); // lỗi thì chỉ ẩn hàng lọc, bài viết vẫn hiện bình thường
      }
    };
    load();
    return () => {
      stale = true;
    };
  }, [groupId]);

  if (tags.length === 0) return null;

  return (
    <div className="card p-3 mb-5">
      <p className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-slate-500">
        <Hash className="w-3.5 h-3.5" /> Chủ đề được nhắc nhiều
      </p>
      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Lọc bài theo hashtag">
        <ChipButton selected={value === ''} onClick={() => onChange('')}>
          Tất cả
        </ChipButton>
        {tags.map(({ tag, count }) => (
          <ChipButton key={tag} selected={value === tag} onClick={() => onChange(value === tag ? '' : tag)}>
            #{tag} · {count}
          </ChipButton>
        ))}
      </div>
    </div>
  );
};
