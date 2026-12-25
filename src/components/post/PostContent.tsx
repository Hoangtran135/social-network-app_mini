import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Repeat2 } from 'lucide-react';
import { splitHashtags } from '../../utils/hashtag';
import { splitSharedPost } from '../../utils/sharedPost';

// Nội dung bài viết: giữ nguyên xuống dòng và biến mỗi #hashtag thành liên kết tới trang /hashtag/<tag>.
// collapsible = true: bài dài hơn LONG_POST_CHARS ký tự chỉ hiện phần đầu, kèm nút "Xem thêm" / "Thu gọn".
// Bài chia sẻ ("[Chia sẻ từ @Tên]: ...") hiện như Facebook: lời nhắn của người chia sẻ ở trên, bài gốc nằm trong một khung riêng.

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

interface HashtagTextProps {
  text: string;
}

/** Đoạn chữ giữ nguyên xuống dòng, mỗi #hashtag là một liên kết. */
const HashtagText: React.FC<HashtagTextProps> = ({ text }) => (
  <p className="whitespace-pre-line break-words">
    {splitHashtags(text).map((part, i) =>
      part.type === 'tag' ? (
        <Link key={i} to={`/hashtag/${encodeURIComponent(part.tag)}`} className="text-blue-600 font-semibold hover:underline">
          {part.label}
        </Link>
      ) : (
        <React.Fragment key={i}>{part.text}</React.Fragment>
      )
    )}
  </p>
);

interface CollapsibleTextProps {
  text: string;
  collapsible: boolean;
}

/** Đoạn chữ có thể thu gọn: dài quá thì hiện phần đầu kèm nút "Xem thêm" / "Thu gọn". */
const CollapsibleText: React.FC<CollapsibleTextProps> = ({ text, collapsible }) => {
  const [expanded, setExpanded] = useState(false);
  const shortText = collapsible ? shortenPost(text) : text;
  const isLong = shortText !== text;

  return (
    <>
      <HashtagText text={expanded ? text : shortText} />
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
    </>
  );
};

interface PostContentProps {
  text: string;
  className?: string;
  collapsible?: boolean;
}

export const PostContent: React.FC<PostContentProps> = ({ text, className = '', collapsible = false }) => {
  const shared = splitSharedPost(text);
  if (!shared) {
    return (
      <div className={className}>
        <CollapsibleText text={text} collapsible={collapsible} />
      </div>
    );
  }

  return (
    <div className={className}>
      {shared.message && <HashtagText text={shared.message} />}
      <figure className="mt-2 rounded-xl border border-slate-200 overflow-hidden" aria-label={`Bài viết được chia sẻ từ ${shared.source}`}>
        <figcaption className="flex items-center gap-1.5 px-3 py-2 bg-slate-50 border-b border-slate-200 text-xs text-slate-500">
          <Repeat2 className="w-3.5 h-3.5" aria-hidden />
          Chia sẻ từ <span className="font-semibold text-slate-700">{shared.source}</span>
        </figcaption>
        <div className="px-3 py-2.5">
          <CollapsibleText text={shared.quote} collapsible={collapsible} />
        </div>
      </figure>
    </div>
  );
};
