import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { splitHashtags } from '../../utils/hashtag';

// Nội dung bài viết: giữ nguyên xuống dòng và biến mỗi #hashtag thành liên kết tới trang /hashtag/<tag>.
// collapsible = true: bài dài hơn LONG_POST_CHARS ký tự chỉ hiện phần đầu, kèm nút "Xem thêm" / "Thu gọn".

export const LONG_POST_CHARS = 400;

/** Phần đầu của bài dài. Cắt ở khoảng trắng gần nhất để không cắt đôi một từ hay #hashtag; bài ngắn thì giữ nguyên. */
function shortenPost(text: string) {
  const chars = [...text]; // tách thành từng ký tự: biểu tượng cảm xúc là một ký tự nên không bị cắt đôi
  if (chars.length <= LONG_POST_CHARS) return text;
  const head = chars.slice(0, LONG_POST_CHARS).join('');
  const lastSpace = head.search(/\s\S*$/);
  const isFarBack = lastSpace < LONG_POST_CHARS / 2; // đoạn chữ liền quá dài (vd một đường link) → đành cắt giữa chừng
  return `${isFarBack ? head : head.slice(0, lastSpace)}…`;
}

interface PostContentProps {
  text: string;
  className?: string;
  collapsible?: boolean;
}

export const PostContent: React.FC<PostContentProps> = ({ text, className = '', collapsible = false }) => {
  const [expanded, setExpanded] = useState(false);
  const shortText = collapsible ? shortenPost(text) : text;
  const isLong = shortText !== text;
  const shownText = expanded ? text : shortText;

  return (
    <div className={className}>
      <p className="whitespace-pre-line break-words">
        {splitHashtags(shownText).map((part, i) =>
          part.type === 'tag' ? (
            <Link key={i} to={`/hashtag/${encodeURIComponent(part.tag)}`} className="text-blue-600 font-semibold hover:underline">
              {part.label}
            </Link>
          ) : (
            <React.Fragment key={i}>{part.text}</React.Fragment>
          )
        )}
      </p>
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded(!expanded)}
          aria-expanded={expanded}
          className="mt-1 text-sm font-semibold text-slate-500 hover:underline"
        >
          {expanded ? 'Thu gọn' : 'Xem thêm'}
        </button>
      )}
    </div>
  );
};
