// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useMediaQuery } from '../../src/hooks/useMediaQuery';

// Hook useMediaQuery: trả về điều kiện CSS có khớp không, và tự cập nhật khi cửa sổ đổi kích thước.

/** matchMedia giả: giữ trạng thái "khớp" và danh sách hàm lắng nghe để test tự bắn sự kiện 'change'. */
const fakeMatchMedia = (initial: boolean) => {
  const state = { matches: initial, listeners: [] as (() => void)[] };
  const mediaList = {
    get matches() {
      return state.matches;
    },
    addEventListener: (_type: string, listener: () => void) => state.listeners.push(listener),
    removeEventListener: (_type: string, listener: () => void) => (state.listeners = state.listeners.filter((l) => l !== listener)),
  };
  vi.stubGlobal('matchMedia', vi.fn(() => mediaList));
  /** Giả lập người dùng kéo cửa sổ: đổi trạng thái rồi báo cho các hàm lắng nghe. */
  const resize = (matches: boolean) => {
    state.matches = matches;
    state.listeners.forEach((listener) => listener());
  };
  return { state, resize };
};

afterEach(() => vi.unstubAllGlobals());

describe('useMediaQuery', () => {
  it('trả về kết quả ban đầu và hỏi đúng điều kiện', () => {
    fakeMatchMedia(true);
    const { result } = renderHook(() => useMediaQuery('(min-width: 96rem)'));
    expect(result.current).toBe(true);
    expect(window.matchMedia).toHaveBeenCalledWith('(min-width: 96rem)');
  });

  it('kéo cửa sổ to / nhỏ → giá trị đổi theo', () => {
    const { resize } = fakeMatchMedia(false);
    const { result } = renderHook(() => useMediaQuery('(min-width: 96rem)'));
    expect(result.current).toBe(false);
    act(() => resize(true));
    expect(result.current).toBe(true);
    act(() => resize(false));
    expect(result.current).toBe(false);
  });

  it('gỡ component → bỏ lắng nghe (không rò rỉ)', () => {
    const { state } = fakeMatchMedia(false);
    const { unmount } = renderHook(() => useMediaQuery('(min-width: 96rem)'));
    expect(state.listeners).toHaveLength(1);
    unmount();
    expect(state.listeners).toHaveLength(0);
  });
});
