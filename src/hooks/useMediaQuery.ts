import { useEffect, useState } from 'react';

/**
 * true khi màn hình khớp điều kiện CSS, ví dụ useMediaQuery('(min-width: 96rem)') = màn rộng từ 1536px.
 * Tự cập nhật khi người dùng kéo to / thu nhỏ cửa sổ.
 */
export const useMediaQuery = (query: string) => {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);

  useEffect(() => {
    const mediaList = window.matchMedia(query);
    const update = () => setMatches(mediaList.matches);
    update(); // điều kiện có thể đã đổi giữa lần render đầu và lúc effect chạy
    mediaList.addEventListener('change', update);
    return () => mediaList.removeEventListener('change', update);
  }, [query]);

  return matches;
};
