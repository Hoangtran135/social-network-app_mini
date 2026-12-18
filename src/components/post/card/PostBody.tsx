import React from 'react';
import { Link } from 'react-router-dom';
import { Post } from '../../../types';
import { topicById, topicLabel } from '../../../utils/topics';
import { PostContent } from '../PostContent';
import { PollView } from '../PollParts';

// Phần thân của thẻ bài viết: nội dung chữ, thăm dò ý kiến, nhãn chủ đề, video, lưới ảnh (bấm ảnh để phóng to).

/** Kích thước một ô ảnh: bài 1 ảnh thì ảnh cao tối đa 32rem; bài 3 ảnh thì ảnh đầu chiếm 2 hàng; còn lại là ô vuông. */
function imageCellClass(total: number, index: number) {
  if (total === 1) return 'max-h-[32rem]';
  if (total === 3 && index === 0) return 'row-span-2';
  return 'aspect-square';
}

interface ImageGridProps {
  images: string[];
  onOpen: (image: string) => void;
}

/** Lưới ảnh: 1 ảnh = ảnh lớn; 2 ảnh = 2 cột; 3 ảnh = 1 ảnh lớn bên trái + 2 ảnh nhỏ; từ 4 ảnh = lưới 2x2 (ô thứ 4 hiện "+N" nếu còn nữa). */
const ImageGrid: React.FC<ImageGridProps> = ({ images, onOpen }) => {
  const shown = images.slice(0, 4);
  const hiddenCount = images.length - shown.length;
  const isSingle = images.length === 1;
  return (
    <div className={`grid gap-0.5 ${isSingle ? 'grid-cols-1' : 'grid-cols-2'}`}>
      {shown.map((image, index) => (
        <button
          key={image}
          type="button"
          aria-label="Xem ảnh lớn"
          onClick={() => onOpen(image)}
          className={`relative block overflow-hidden bg-slate-100 ${imageCellClass(images.length, index)}`}
        >
          <img src={image} alt="" loading="lazy" className={`w-full object-cover ${isSingle ? 'max-h-[32rem]' : 'h-full'}`} />
          {hiddenCount > 0 && index === 3 && (
            <span className="absolute inset-0 bg-black/55 text-white text-2xl font-semibold flex items-center justify-center">
              +{hiddenCount}
            </span>
          )}
        </button>
      ))}
    </div>
  );
};

interface TopicTagsProps {
  topics: string[];
}

/** Nhãn chủ đề của bài; bấm vào thì tìm các bài cùng chủ đề. */
const TopicTags: React.FC<TopicTagsProps> = ({ topics }) => (
  <div className="px-5 pb-3 flex flex-wrap gap-1.5" aria-label="Nhãn chủ đề">
    {topics.map((id) => (
      <Link
        key={id}
        to={`/search?q=${encodeURIComponent(topicLabel(id))}`}
        className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 text-[11px] font-semibold hover:bg-blue-100"
      >
        {topicById(id)?.emoji} {topicLabel(id)}
      </Link>
    ))}
  </div>
);

interface PostBodyProps {
  post: Post;
  onOpenImage: (image: string) => void;
}

export const PostBody: React.FC<PostBodyProps> = ({ post, onOpenImage }) => (
  <>
    {post.content && <PostContent text={post.content} collapsible className="px-5 pb-3 text-slate-800" />}
    {post.poll && <PollView postId={post.id} poll={post.poll} />}
    {!!post.topics?.length && <TopicTags topics={post.topics} />}
    {post.video && <video src={post.video} controls preload="metadata" className="w-full max-h-[32rem] bg-black" />}
    {!!post.images?.length && <ImageGrid images={post.images} onOpen={onOpenImage} />}
  </>
);
