import { api } from './api';

// Thu thập CỬ CHỈ của người dùng với các bài trong bảng tin để server hiểu sở thích thật (xem server/recommend.ts):
// bài nằm trong màn hình ≥ 1 giây = "view", dừng lại ≥ 3 giây = "dwell" (kèm thời lượng), mở bình luận = "click", bấm "không quan tâm" = "not_interested".
// Sự kiện được gom thành lô và gửi mỗi 8 giây, khi chuyển tab / rời trang, hoặc khi đủ 20 sự kiện — không gửi từng cái để không tốn mạng.

export type SignalEvent = { postId: string; type: 'view' | 'dwell' | 'click' | 'not_interested'; ms?: number };

export const VIEW_MS = 1000;
export const DWELL_MS = 3000;
const FLUSH_EVERY = 8000;
const BATCH = 20;

let queue: SignalEvent[] = [];
let timer: ReturnType<typeof setTimeout> | undefined;
const viewed = new Set<string>(); // mỗi bài chỉ tính "view" một lần trong một phiên

/** Gửi ngay những gì đang chờ (lỗi mạng thì bỏ qua — tín hiệu mất đi không ảnh hưởng gì). */
export function flushSignals() {
  clearTimeout(timer);
  timer = undefined;
  const events = queue.splice(0, 50);
  if (events.length) api.post('/signals', { events }).catch(() => {});
}

export function queueSignal(event: SignalEvent) {
  if (event.type === 'view') {
    if (viewed.has(event.postId)) return;
    viewed.add(event.postId);
  }
  queue.push(event);
  if (queue.length >= BATCH) flushSignals();
  else timer ??= setTimeout(flushSignals, FLUSH_EVERY);
}

/** Ghi nhận một lần bài nằm trong màn hình trong `ms` mili-giây: đủ lâu thì thành view, rất lâu thì thành dwell. */
export function recordVisibility(postId: string, ms: number) {
  if (ms >= VIEW_MS) queueSignal({ postId, type: 'view' });
  if (ms >= DWELL_MS) queueSignal({ postId, type: 'dwell', ms: Math.round(ms) });
}

/** Chỉ dùng cho test: xoá hàng chờ và bộ nhớ "đã xem". */
export function resetSignals() {
  clearTimeout(timer);
  timer = undefined;
  queue = [];
  viewed.clear();
}

if (typeof document !== 'undefined') {
  document.addEventListener('visibilitychange', () => document.visibilityState === 'hidden' && flushSignals());
  window.addEventListener('pagehide', flushSignals);
}
