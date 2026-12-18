import { useEffect, useState } from 'react';

const TICK_MS = 100; // cứ 100ms...
const STEP_PERCENT = 2; // ...tăng thanh tiến trình 2% → 50 lần × 100ms = 5 giây cho một story

/**
 * Điều khiển việc phát danh sách `count` story, bắt đầu từ story thứ `startIndex`:
 * - index: story đang xem; progress: thanh tiến trình của story đó (0 → 100%).
 * - Tự chạy thanh tiến trình (trừ khi paused); đầy 100% thì sang story sau. Hết story thì gọi onFinish (đóng trình xem).
 * - Phím mũi tên trái / phải để lùi / tiến (trừ lúc đang gõ trong ô nhập).
 */
export function useStoryPlayer(count: number, startIndex: number, paused: boolean, onFinish: () => void) {
  const [index, setIndex] = useState(startIndex);
  const [progress, setProgress] = useState(0);

  const next = () => {
    if (index < count - 1) setIndex(index + 1);
    else onFinish();
  };
  const prev = () => {
    if (index > 0) setIndex(index - 1);
  };
  const resetProgress = () => setProgress(0);

  // Phím mũi tên trái / phải
  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowRight') next();
      if (e.key === 'ArrowLeft') prev();
    };
    document.addEventListener('keydown', handleKey);
    return () => document.removeEventListener('keydown', handleKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- next / prev đổi theo index nên chỉ cần đăng ký lại phím khi index hoặc số story đổi
  }, [index, count]);

  // Chạy thanh tiến trình
  useEffect(() => {
    if (paused) return;
    const timer = setInterval(() => setProgress((value) => value + STEP_PERCENT), TICK_MS);
    return () => clearInterval(timer);
  }, [paused]);

  // Đầy thanh thì sang story sau
  useEffect(() => {
    if (progress >= 100) next();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ kiểm tra khi thanh tiến trình thay đổi
  }, [progress]);

  return { index, progress, next, prev, resetProgress };
}
