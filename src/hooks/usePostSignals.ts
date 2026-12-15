import { RefObject, useEffect } from 'react';
import { recordVisibility } from '../utils/postSignals';

// Theo dõi một thẻ bài: bài nằm ≥ 60% trong màn hình thì bấm giờ; rời đi / bị gỡ khỏi trang thì ghi lại đã xem bao lâu (xem utils/postSignals.ts).
// Cách dùng: usePostSignals(articleRef, post.id, !isMine);

export function usePostSignals(ref: RefObject<HTMLElement | null>, postId: string, enabled: boolean) {
  useEffect(() => {
    const element = ref.current;
    if (!enabled || !element) return;
    let since = 0;
    const stop = () => {
      if (since) recordVisibility(postId, Date.now() - since);
      since = 0;
    };
    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries[entries.length - 1].isIntersecting;
        if (visible && !since) since = Date.now();
        else if (!visible) stop();
      },
      { threshold: 0.6 }
    );
    observer.observe(element);
    return () => {
      stop();
      observer.disconnect();
    };
  }, [ref, postId, enabled]);
}
