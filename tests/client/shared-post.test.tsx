// @vitest-environment jsdom
import { describe, it, expect, beforeEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, screen, within } from './harness';
import { db } from './fakeServer';
import { splitSharedPost } from '../../src/utils/sharedPost';

// Bài chia sẻ hiện bài gốc trong một khung riêng (kiểu Facebook): lời nhắn ở trên, khung "Chia sẻ từ ..." ở dưới.

beforeEach(() => installBrowserStubs());

/** Đặt nội dung cho bài p1 (bài của "Bạn Một") trước khi mở trang. */
function withContent(content: string) {
  return () => {
    db.posts[0].content = content;
  };
}

describe('splitSharedPost', () => {
  it('tách lời nhắn, tên nguồn và nội dung bài gốc', () => {
    expect(splitSharedPost('Hay quá!\n\n[Chia sẻ từ @Bạn Hai]:\nNội dung gốc')).toEqual({ message: 'Hay quá!', source: 'Bạn Hai', quote: 'Nội dung gốc' });
  });

  it('chia sẻ không kèm lời nhắn → lời nhắn rỗng', () => {
    expect(splitSharedPost('[Chia sẻ từ @Tiệm bánh]:\nBánh mới ra lò')).toEqual({ message: '', source: 'Tiệm bánh', quote: 'Bánh mới ra lò' });
  });

  it('bài thường → null', () => {
    expect(splitSharedPost('Một bài bình thường [không phải chia sẻ]')).toBeNull();
  });
});

describe('Bài chia sẻ hiển thị kiểu Facebook', () => {
  it('lời nhắn ở trên, bài gốc nằm trong khung "Chia sẻ từ ..." và hashtag vẫn bấm được', async () => {
    renderApp('/post/p1', { seed: withContent('Đọc thử nhé 👇\n\n[Chia sẻ từ @Bạn Hai]:\nNội dung bài gốc #dulich') });
    const box = await screen.findByRole('figure', { name: 'Bài viết được chia sẻ từ Bạn Hai' });
    expect(within(box).getByText('Bạn Hai')).toBeTruthy();
    expect(within(box).getByText(/Nội dung bài gốc/)).toBeTruthy();
    expect(within(box).getByRole('link', { name: '#dulich' }).getAttribute('href')).toBe('/hashtag/dulich');
    expect(within(box).queryByText('Đọc thử nhé 👇')).toBeNull();
    expect(screen.getByText('Đọc thử nhé 👇')).toBeTruthy();
    expect(screen.queryByText(/\[Chia sẻ từ @/)).toBeNull(); // không còn hiện chữ thô
  });

  it('bài gốc dài được thu gọn, bấm "Xem thêm" để đọc hết', async () => {
    const longText = `${'Đoạn văn rất dài. '.repeat(40)}KẾT_THÚC`;
    const { user } = renderApp('/', { seed: withContent(`[Chia sẻ từ @Bạn Hai]:\n${longText}`) });
    const box = await screen.findByRole('figure', { name: 'Bài viết được chia sẻ từ Bạn Hai' });
    expect(within(box).queryByText(/KẾT_THÚC/)).toBeNull();
    await user.click(within(box).getByRole('button', { name: 'Xem thêm' }));
    expect(within(box).getByText(/KẾT_THÚC/)).toBeTruthy();
  });
});
