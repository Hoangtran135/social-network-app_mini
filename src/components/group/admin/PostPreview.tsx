import React from 'react';
import { Post } from '../../../types';
import { MutedText } from '../../ui';
import { PostContent } from '../../post/PostContent';

// Bản xem trước một bài viết trong tab Quản trị nhóm (bài chờ duyệt, bài bị báo cáo):
// hiện đủ chữ, ảnh, video và các lựa chọn thăm dò để quản trị viên xem rồi mới quyết định duyệt hay xoá.

interface PostPreviewProps {
  post: Post;
}

export const PostPreview: React.FC<PostPreviewProps> = ({ post }) => (
  <div className="mt-2 space-y-2">
    {post.content ? <PostContent text={post.content} collapsible className="text-sm text-slate-800" /> : <MutedText>(bài viết không có chữ)</MutedText>}

    {!!post.images?.length && (
      <div className="flex flex-wrap gap-2">
        {post.images.map((image, i) => (
          <a key={image} href={image} target="_blank" rel="noreferrer" aria-label={`Mở ảnh ${i + 1}`}>
            <img src={image} alt="" loading="lazy" className="size-20 rounded-lg object-cover" />
          </a>
        ))}
      </div>
    )}

    {post.video && <video src={post.video} controls preload="metadata" aria-label="Video của bài viết" className="w-full max-h-64 rounded-lg bg-black" />}

    {post.poll && (
      <ul className="list-disc pl-5 text-sm text-slate-700" aria-label="Các lựa chọn thăm dò">
        {post.poll.options.map((option, i) => (
          <li key={i}>{option.text}</li>
        ))}
      </ul>
    )}
  </div>
);
