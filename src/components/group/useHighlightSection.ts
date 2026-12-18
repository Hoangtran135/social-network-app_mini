import { useEffect } from 'react';

const HIGHLIGHT = ['ring-2', 'ring-blue-500'];
const HIGHLIGHT_MS = 2000;

/**
 * Cuộn tới phần tử có id = `elementId` và viền sáng nó trong 2 giây (dùng khi mở trang từ một thông báo).
 * elementId = null thì không làm gì.
 */
export function useHighlightSection(elementId: string | null) {
  useEffect(() => {
    if (!elementId) return;
    const element = document.getElementById(elementId);
    element?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    element?.classList.add(...HIGHLIGHT);
    const timer = setTimeout(() => element?.classList.remove(...HIGHLIGHT), HIGHLIGHT_MS);
    return () => clearTimeout(timer);
  }, [elementId]);
}
