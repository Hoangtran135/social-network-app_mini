import { useEffect, useRef } from 'react';
import { Comment } from '../../../types';

const HIGHLIGHT = ['bg-blue-50', 'ring-2', 'ring-blue-500', 'rounded-2xl', 'p-1'];

/**
 * Mở bài từ thông báo "A đã bình luận...": khi bình luận đó đã tải về thì cuộn tới và tô sáng nó trong 3 giây.
 * Cuộn thêm một lần sau 0,4 giây vì ảnh tải xong có thể làm trang xê dịch. Chỉ làm một lần.
 */
export function useScrollToComment(commentId: string | undefined, comments: Comment[]) {
  const done = useRef(false);
  const isLoaded = !!commentId && comments.some((comment) => comment.id === commentId);

  useEffect(() => {
    if (!isLoaded || done.current) return;
    done.current = true;
    const element = document.getElementById(`comment-${commentId}`);
    const scroll = () => element?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    scroll();
    setTimeout(scroll, 400);
    element?.classList.add(...HIGHLIGHT);
    setTimeout(() => element?.classList.remove(...HIGHLIGHT), 3000);
  }, [isLoaded, commentId]);
}
