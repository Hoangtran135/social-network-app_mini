/* eslint-disable react-refresh/only-export-components -- file hỗ trợ test, không phải module giao diện */
import React from 'react';
import { vi, expect } from 'vitest';
import { render, screen, waitFor, act, within, fireEvent } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, useLocation } from 'react-router-dom';
import { AppProviders, AppRoutes, PageTitle, ScrollToTop } from '../../src/App';
import { resetDb, setLoggedIn } from './fakeServer';

// Dựng cả ứng dụng (Provider thật + Route thật) trong MemoryRouter, nói chuyện với backend giả (fakeServer.ts).

/** Hiện đường dẫn hiện tại ra DOM để test kiểm tra điều hướng. */
const LocationProbe: React.FC = () => <div data-testid="location">{useLocation().pathname + useLocation().search}</div>;

/** Các callback IntersectionObserver đang đăng ký (cuộn vô hạn). Gọi triggerInfiniteScroll() để giả lập "cuộn tới cuối". */
const observers: ((entries: { isIntersecting: boolean }[]) => void)[] = [];
export const triggerInfiniteScroll = (isIntersecting = true) => act(() => observers.forEach((cb) => cb([{ isIntersecting }])));
/** Giả lập một phần tử hiện / rời khỏi màn hình với tỉ lệ nhìn thấy `ratio` (vd reel chiếm ≥ 70% khung thì được phát). */
export const triggerIntersection = async (isIntersecting: boolean, ratio = isIntersecting ? 1 : 0) => {
  // Khi máy bận, hiệu ứng đăng ký observer của component có thể chậm hơn một nhịp → chờ có observer rồi mới kích hoạt
  await waitFor(() => expect(observers.length).toBeGreaterThan(0));
  await act(async () => observers.forEach((cb) => cb([{ isIntersecting, intersectionRatio: ratio } as { isIntersecting: boolean }])));
};

/**
 * Giả lập matchMedia cho điều kiện "(min-width: ...)": so với bề rộng cửa sổ window.innerWidth
 * (jsdom mặc định 1024px; test cần màn rộng thì đặt window.innerWidth lớn hơn trước khi render).
 * Điều kiện khác (vd prefers-color-scheme) → false.
 */
const matchesMinWidth = (query: string) => {
  const found = query.match(/min-width:\s*([\d.]+)(px|rem)/);
  if (!found) return false;
  const value = Number(found[1]);
  const minWidthPx = found[2] === 'rem' ? value * 16 : value;
  return window.innerWidth >= minWidthPx;
};

export function installBrowserStubs() {
  observers.length = 0;
  window.innerWidth = 1024; // test trước có thể đã đổi bề rộng cửa sổ
  class FakeObserver {
    constructor(callback: (entries: { isIntersecting: boolean }[]) => void) {
      observers.push(callback);
    }
    observe() {}
    unobserve() {}
    disconnect() {}
  }
  vi.stubGlobal('IntersectionObserver', FakeObserver);
  vi.stubGlobal('matchMedia', (q: string) => ({ matches: matchesMinWidth(q), media: q, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {} }));
  Element.prototype.scrollIntoView = vi.fn();
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn().mockResolvedValue(undefined) }, configurable: true });
  localStorage.clear(); // mỗi test bắt đầu với trình duyệt "sạch" (lịch sử tìm kiếm, bản nháp...)
}

export function renderApp(path = '/', { loggedIn = true, seed }: { loggedIn?: boolean; seed?: () => void } = {}) {
  resetDb();
  seed?.(); // đổi dữ liệu giả (vd xoá hết bài viết) TRƯỚC khi ứng dụng tải dữ liệu
  setLoggedIn(loggedIn);
  const user = userEvent.setup();
  const utils = render(
    <MemoryRouter initialEntries={[path]}>
      <ScrollToTop />
      <PageTitle />
      <AppProviders>
        <AppRoutes />
        <LocationProbe />
      </AppProviders>
    </MemoryRouter>
  );
  return { user, ...utils, location: () => screen.getByTestId('location').textContent };
}

/** Chờ dữ liệu ban đầu của bảng tin tải xong. */
export const feedLoaded = () => screen.findByText('Bài của bạn một');

/** Thẻ bài viết theo id (<article id="post-<id>">). */
export const post = (id: string) => document.getElementById(`post-${id}`) as HTMLElement;

export { screen, waitFor, act, userEvent, within, fireEvent };
