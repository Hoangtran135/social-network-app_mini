// Bài chia sẻ do server tạo có dạng "<lời nhắn>\n\n[Chia sẻ từ @Tên]:\n<nội dung bài gốc>" (xem server/routes/posts/interact.ts).
// Tách ra từng phần để giao diện hiện bài gốc trong một khung riêng như Facebook.

const SHARE_MARK = /\[Chia sẻ từ @([^\]\n]+)\]:\n?/;

export interface SharedPostParts {
  /** Lời nhắn của người chia sẻ (có thể rỗng). */
  message: string;
  /** Tên người / trang đăng bài gốc. */
  source: string;
  /** Nội dung bài gốc. */
  quote: string;
}

/** Tách bài chia sẻ thành lời nhắn + tên nguồn + nội dung bài gốc; không phải bài chia sẻ thì trả về null. */
export function splitSharedPost(text: string): SharedPostParts | null {
  const match = SHARE_MARK.exec(text);
  if (!match) return null;
  return {
    message: text.slice(0, match.index).trim(),
    source: match[1],
    quote: text.slice(match.index + match[0].length),
  };
}
