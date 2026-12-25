// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

import { installBrowserStubs, renderApp, feedLoaded, screen, waitFor, within, act } from './harness';
import { db, calls, makeUser, serverEmit } from './fakeServer';
import type { Conversation, Message } from '../../src/types';

// Chat (phần thêm): trả lời, sửa, ghim, tìm kiếm, kho tệp, tắt thông báo, quản lý nhóm chat, ghi âm, sự kiện realtime.

beforeEach(() => installBrowserStubs());
afterEach(() => vi.unstubAllGlobals());
type Ctx = ReturnType<typeof renderApp>;

const messageBox = () => screen.getByPlaceholderText(/^(Nhập|Sửa) tin nhắn\.\.\.$/) as HTMLInputElement;
const bubbleOf = (text: string) => screen.getByText(text).closest('[id^="message-"]') as HTMLElement;
const confirmDialog = async (user: Ctx['user']) => user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Đồng ý' }));
const lastCall = (method: string, path: string) => [...calls].reverse().find((c) => c.method === method && c.path === path);

/** Một tin nhắn mẫu trong cuộc trò chuyện cv1. */
function message(id: string, content: string, extra: Partial<Message> = {}): Message {
  const fromMe = extra.senderId === 'u1';
  return {
    id,
    conversationId: 'cv1',
    kind: 'text',
    senderId: 'f1',
    senderName: fromMe ? 'Trần Xuân Hoàng' : 'Bạn Một',
    senderAvatar: '/a.png',
    content,
    createdAt: new Date(Date.now() - 60_000).toISOString(),
    isRead: true,
    ...extra,
  };
}

/** Nhóm chat mẫu: tôi tạo, có Bạn Một và Người Lạ. */
function groupChat(extra: Partial<Conversation> = {}): Conversation {
  return {
    id: 'cvg',
    isGroup: true,
    name: 'Hội bạn thân',
    avatar: '/group.png',
    participants: [db.me, makeUser('f1', 'Bạn Một'), makeUser('s1', 'Người Lạ')],
    nicknames: {},
    createdById: 'u1',
    unreadCount: 0,
    updatedAt: new Date().toISOString(),
    ...extra,
  };
}

/** Mở bảng tin rồi mở một cuộc trò chuyện (bấm dòng có chữ `rowText`) qua menu tin nhắn. */
async function openChat(seed?: () => void, rowText: string | RegExp = 'Bạn: Chào bạn') {
  const ctx = renderApp('/', { seed });
  await feedLoaded();
  await ctx.user.click(screen.getByRole('button', { name: 'Tin nhắn' }));
  await ctx.user.click(await screen.findByText(rowText));
  await screen.findByPlaceholderText('Nhập tin nhắn...');
  return ctx;
}

const openMenuItem = async (user: Ctx['user'], name: string) => {
  await user.click(screen.getByRole('button', { name: 'Tuỳ chọn' }));
  await user.click(screen.getByRole('button', { name }));
};

describe('Trả lời một tin nhắn', () => {
  it('bấm "Trả lời" → thanh "Đang trả lời"; gửi đi kèm replyToId, tin mới có trích dẫn; bấm trích dẫn thì cuộn tới tin gốc', async () => {
    const { user } = await openChat();
    await user.click(within(bubbleOf('Xin chào')).getByRole('button', { name: 'Trả lời tin nhắn' }));
    expect(screen.getByText('Đang trả lời Bạn Một')).toBeTruthy();
    await user.type(messageBox(), 'Chào lại nè');
    await user.click(screen.getByRole('button', { name: 'Gửi' }));

    await waitFor(() => expect(lastCall('POST', '/messages/conversations/cv1/messages')?.body).toMatchObject({ replyToId: 'm1' }));
    const reply = bubbleOf('Chào lại nè');
    expect(within(reply).getByText('Trả lời Bạn Một')).toBeTruthy();
    expect(screen.queryByText('Đang trả lời Bạn Một')).toBeNull();

    (Element.prototype.scrollIntoView as ReturnType<typeof vi.fn>).mockClear();
    await user.click(within(reply).getByRole('button', { name: /Trả lời Bạn Một/ }));
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled();
  });

  it('bấm X ở thanh "Đang trả lời" thì thôi trả lời', async () => {
    const { user } = await openChat();
    await user.click(within(bubbleOf('Xin chào')).getByRole('button', { name: 'Trả lời tin nhắn' }));
    await user.click(screen.getByRole('button', { name: 'Thôi trả lời' }));
    expect(screen.queryByText('Đang trả lời Bạn Một')).toBeNull();
  });

  it('trích dẫn tin đã thu hồi / chỉ có tệp hiện chữ thay thế', async () => {
    await openChat(() => {
      db.messages.cv1.push(
        message('m3', 'Đáp tin bị thu hồi', { replyTo: { id: 'mx', senderId: 'u1', senderName: 'Trần Xuân Hoàng', content: '', hasAttachment: false, isRecalled: true } }),
        message('m4', 'Đáp tin ảnh', { replyTo: { id: 'my', senderId: 'u1', senderName: 'Trần Xuân Hoàng', content: '', hasAttachment: true, isRecalled: false } })
      );
    });
    expect(within(bubbleOf('Đáp tin bị thu hồi')).getByText('Tin nhắn đã được thu hồi')).toBeTruthy();
    expect(within(bubbleOf('Đáp tin ảnh')).getByText('Tệp đính kèm')).toBeTruthy();
  });
});

describe('Sửa tin nhắn', () => {
  it('chỉ tin của mình có nút Sửa; sửa xong hiện "Đã chỉnh sửa"', async () => {
    const { user } = await openChat();
    expect(within(bubbleOf('Xin chào')).queryByRole('button', { name: 'Sửa tin nhắn' })).toBeNull();
    await user.click(within(bubbleOf('Chào bạn')).getByRole('button', { name: 'Sửa tin nhắn' }));
    expect(screen.getByText('Đang sửa tin nhắn')).toBeTruthy();
    expect(messageBox().value).toBe('Chào bạn');
    expect(screen.queryByRole('button', { name: 'Đính kèm' })).toBeNull();

    await user.clear(messageBox());
    await user.type(messageBox(), 'Chào bạn nhé');
    await user.click(screen.getByRole('button', { name: 'Lưu tin nhắn đã sửa' }));
    await waitFor(() => expect(lastCall('PATCH', '/messages/conversations/cv1/messages/m2')?.body).toEqual({ content: 'Chào bạn nhé' }));
    expect(await screen.findByText('Chào bạn nhé')).toBeTruthy();
    expect(within(bubbleOf('Chào bạn nhé')).getByText(/Đã chỉnh sửa/)).toBeTruthy();
    expect(messageBox().value).toBe('');
    expect(messageBox().placeholder).toBe('Nhập tin nhắn...');
  });

  it('không đổi gì mà bấm lưu → thoát chế độ sửa, không gọi API; "Thôi sửa" xoá nội dung cũ khỏi ô nhập', async () => {
    const { user } = await openChat();
    await user.click(within(bubbleOf('Chào bạn')).getByRole('button', { name: 'Sửa tin nhắn' }));
    await user.click(screen.getByRole('button', { name: 'Lưu tin nhắn đã sửa' }));
    expect(lastCall('PATCH', '/messages/conversations/cv1/messages/m2')).toBeUndefined();
    expect(screen.queryByText('Đang sửa tin nhắn')).toBeNull();

    await user.click(within(bubbleOf('Chào bạn')).getByRole('button', { name: 'Sửa tin nhắn' }));
    await user.click(screen.getByRole('button', { name: 'Thôi sửa' }));
    expect(messageBox().value).toBe('');
  });

  it('đang trả lời mà bấm sửa thì chuyển sang sửa (và ngược lại); sửa lỗi thì giữ nguyên để sửa tiếp', async () => {
    const { user } = await openChat();
    await user.click(within(bubbleOf('Xin chào')).getByRole('button', { name: 'Trả lời tin nhắn' }));
    await user.click(within(bubbleOf('Chào bạn')).getByRole('button', { name: 'Sửa tin nhắn' }));
    expect(screen.queryByText('Đang trả lời Bạn Một')).toBeNull();

    db.failNext.add('PATCH /messages/conversations/cv1/messages/m2');
    await user.type(messageBox(), '!');
    await user.click(screen.getByRole('button', { name: 'Lưu tin nhắn đã sửa' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Lỗi máy chủ giả lập');
    expect(messageBox().value).toBe('Chào bạn!');
    expect(screen.getByText('Đang sửa tin nhắn')).toBeTruthy();

    await user.click(within(bubbleOf('Xin chào')).getByRole('button', { name: 'Trả lời tin nhắn' }));
    expect(screen.queryByText('Đang sửa tin nhắn')).toBeNull();
  });

  it('sửa tin cuối cùng thì dòng xem trước ở danh sách chat cũng đổi', async () => {
    const { user } = await openChat(() => {
      db.conversations[0].lastMessage = db.messages.cv1[1];
    });
    await user.click(within(bubbleOf('Chào bạn')).getByRole('button', { name: 'Sửa tin nhắn' }));
    await user.type(messageBox(), ' nha');
    await user.click(screen.getByRole('button', { name: 'Lưu tin nhắn đã sửa' }));
    await screen.findByText('Chào bạn nha');
    await user.click(screen.getByRole('button', { name: 'Tin nhắn' }));
    expect(await screen.findByText('Bạn: Chào bạn nha')).toBeTruthy();
  });
});

describe('Ghim tin nhắn', () => {
  it('ghim → thanh tin ghim + nhãn "Đã ghim" + tin hệ thống; bấm thanh thì nhảy tới tin và tô sáng; bỏ ghim thì mất', async () => {
    const { user } = await openChat();
    await user.click(within(bubbleOf('Xin chào')).getByRole('button', { name: 'Ghim tin nhắn' }));
    const banner = await screen.findByRole('button', { name: 'Tin nhắn đang ghim' });
    expect(banner.textContent).toContain('Bạn Một: Xin chào');
    expect(within(bubbleOf('Xin chào')).getByText('Đã ghim')).toBeTruthy();
    expect(screen.getByText(/đã ghim một tin nhắn\./)).toBeTruthy();

    await user.click(banner);
    expect(bubbleOf('Xin chào').className).toContain('bg-amber-100');

    await user.click(within(bubbleOf('Xin chào')).getByRole('button', { name: 'Bỏ ghim tin nhắn' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Tin nhắn đang ghim' })).toBeNull());
  });

  it('tô sáng tự tắt sau 2 giây', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      const { user } = await openChat(() => {
        db.conversations[0].pinnedMessage = { id: 'm1', senderId: 'f1', senderName: 'Bạn Một', content: 'Xin chào', hasAttachment: false, isRecalled: false };
      });
      await user.click(await screen.findByRole('button', { name: 'Tin nhắn đang ghim' }));
      expect(bubbleOf('Xin chào').className).toContain('bg-amber-100');
      await act(async () => {
        vi.advanceTimersByTime(2100);
      });
      expect(bubbleOf('Xin chào').className).not.toContain('bg-amber-100');
    } finally {
      vi.useRealTimers();
    }
  });

  it('thu hồi tin đang ghim → thanh tin ghim biến mất', async () => {
    const { user } = await openChat(() => {
      db.conversations[0].pinnedMessage = { id: 'm2', senderId: 'u1', senderName: 'Trần Xuân Hoàng', content: 'Chào bạn', hasAttachment: false, isRecalled: false };
    });
    expect(await screen.findByRole('button', { name: 'Tin nhắn đang ghim' })).toBeTruthy();
    await user.click(within(bubbleOf('Chào bạn')).getByTitle('Thu hồi'));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Tin nhắn đang ghim' })).toBeNull());
  });

  it('ghim lỗi → báo lỗi, không có thanh ghim', async () => {
    const { user } = await openChat();
    db.failNext.add('POST /messages/conversations/cv1/messages/m1/pin');
    await user.click(within(bubbleOf('Xin chào')).getByRole('button', { name: 'Ghim tin nhắn' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Lỗi máy chủ giả lập');
    expect(screen.queryByRole('button', { name: 'Tin nhắn đang ghim' })).toBeNull();
  });
});

describe('Tìm kiếm trong cuộc trò chuyện', () => {
  it('gõ từ khoá → kết quả; bấm kết quả → đóng ô tìm, tô sáng tin đó', async () => {
    const { user } = await openChat();
    await openMenuItem(user, 'Tìm kiếm trong cuộc trò chuyện');
    await user.type(screen.getByRole('textbox', { name: 'Tìm trong cuộc trò chuyện' }), 'xin');
    const result = await screen.findByRole('button', { name: /Bạn Một.*Xin chào/ });
    await waitFor(() => expect(lastCall('GET', '/messages/conversations/cv1/messages/search?q=xin')).toBeTruthy());
    await user.click(result);
    expect(screen.queryByRole('textbox', { name: 'Tìm trong cuộc trò chuyện' })).toBeNull();
    expect(bubbleOf('Xin chào').className).toContain('bg-amber-100');
  });

  it('không có kết quả → báo; xoá hết chữ → ẩn kết quả; nút X đóng ô tìm', async () => {
    const { user } = await openChat();
    await openMenuItem(user, 'Tìm kiếm trong cuộc trò chuyện');
    const box = screen.getByRole('textbox', { name: 'Tìm trong cuộc trò chuyện' });
    await user.type(box, 'không có đâu');
    expect(await screen.findByText('Không có tin nhắn nào khớp')).toBeTruthy();
    await user.clear(box);
    await waitFor(() => expect(screen.queryByText('Không có tin nhắn nào khớp')).toBeNull());
    await user.click(screen.getByRole('button', { name: 'Đóng tìm kiếm' }));
    expect(screen.queryByRole('textbox', { name: 'Tìm trong cuộc trò chuyện' })).toBeNull();
  });

  it('tìm lỗi → coi như không có kết quả', async () => {
    const { user } = await openChat();
    await openMenuItem(user, 'Tìm kiếm trong cuộc trò chuyện');
    db.failNext.add('GET /messages/conversations/cv1/messages/search');
    await user.type(screen.getByRole('textbox', { name: 'Tìm trong cuộc trò chuyện' }), 'x');
    expect(await screen.findByText('Không có tin nhắn nào khớp')).toBeTruthy();
  });
});

describe('File phương tiện và tệp', () => {
  const seedFiles = () => {
    db.messages.cv1.push(
      message('m5', '', { attachments: [{ type: 'image', url: '/uploads/bien.png', name: 'bien.png' }] }),
      message('m6', '', { attachments: [{ type: 'file', url: '/uploads/clip.mp4', name: 'clip.mp4' }] }),
      message('m7', '', { senderId: 'u1', attachments: [{ type: 'audio', url: '/uploads/voice.webm', name: 'Ghi âm 1.webm' }] })
    );
  };

  it('3 tab: ảnh dạng lưới, video & tệp dạng đường dẫn, ghi âm nghe được', async () => {
    const { user } = await openChat(seedFiles);
    await openMenuItem(user, 'File phương tiện và tệp');
    const dialog = await screen.findByRole('dialog', { name: 'File phương tiện và tệp' });
    expect(await within(dialog).findByRole('img', { name: 'bien.png' })).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Video & tệp' }));
    expect(within(dialog).getByRole('link', { name: /clip\.mp4/ }).getAttribute('href')).toBe('/uploads/clip.mp4');
    await user.click(within(dialog).getByRole('button', { name: 'Ghi âm' }));
    expect(dialog.querySelector('audio')?.getAttribute('src')).toBe('/uploads/voice.webm');
    await user.click(within(dialog).getByRole('button', { name: 'Đóng' }));
    expect(screen.queryByRole('dialog', { name: 'File phương tiện và tệp' })).toBeNull();
  });

  it('chưa có tệp → "Chưa có gì ở đây"; tải lỗi → báo lỗi', async () => {
    const { user } = await openChat();
    await openMenuItem(user, 'File phương tiện và tệp');
    expect(await screen.findByText('Chưa có gì ở đây')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Đóng' }));

    db.failNext.add('GET /messages/conversations/cv1/media');
    await openMenuItem(user, 'File phương tiện và tệp');
    expect(await screen.findByText('Không tải được, vui lòng thử lại.')).toBeTruthy();
  });

  it('tin ghi âm hiện trình phát ngay trong bong bóng; danh sách chat ghi "Đã gửi một tin nhắn thoại"', async () => {
    const seed = () => {
      seedFiles();
      db.conversations[0].lastMessage = db.messages.cv1.at(-1);
    };
    await openChat(seed, 'Bạn: Đã gửi một tin nhắn thoại');
    expect(screen.getByLabelText('Tin nhắn thoại').getAttribute('src')).toBe('/uploads/voice.webm');
  });
});

describe('Tắt thông báo', () => {
  it('tắt → biểu tượng chuông gạch, tin mới tới không hiện thông báo nổi; bật lại thì có', async () => {
    const { user } = await openChat();
    await openMenuItem(user, 'Tắt thông báo');
    expect(await screen.findByText('Đã tắt thông báo cuộc trò chuyện.')).toBeTruthy();
    expect(screen.getAllByLabelText('Đã tắt thông báo').length).toBeGreaterThan(0);
    expect(lastCall('POST', '/messages/conversations/cv1/mute')?.body).toEqual({ muted: true });

    act(() => serverEmit('message:new', { conversationId: 'cv1', message: message('m9', 'Tin lúc tắt thông báo') }));
    expect(await screen.findByText('Tin lúc tắt thông báo')).toBeTruthy();
    expect(screen.queryByText('Bạn Một: Tin lúc tắt thông báo')).toBeNull();

    await openMenuItem(user, 'Bật thông báo');
    expect(await screen.findByText('Đã bật lại thông báo.')).toBeTruthy();
    act(() => serverEmit('message:new', { conversationId: 'cv1', message: message('m10', 'Tin lúc bật thông báo') }));
    expect(await screen.findByText('Bạn Một: Tin lúc bật thông báo')).toBeTruthy();
  });

  it('cuộc trò chuyện đã tắt thông báo có biểu tượng ở danh sách chat; tắt lỗi thì báo lỗi', async () => {
    const { user } = renderApp('/', {
      seed: () => {
        db.conversations[0].mutedBy = ['u1'];
      },
    });
    await feedLoaded();
    await user.click(screen.getByRole('button', { name: 'Tin nhắn' }));
    const row = (await screen.findByText('Bạn: Chào bạn')).closest('button') as HTMLElement;
    expect(within(row).getByLabelText('Đã tắt thông báo')).toBeTruthy();

    await user.click(row);
    db.failNext.add('POST /messages/conversations/cv1/mute');
    await openMenuItem(user, 'Bật thông báo');
    expect((await screen.findByRole('alert')).textContent).toContain('Lỗi máy chủ giả lập');
  });
});

describe('Quản lý nhóm chat', () => {
  const seedGroup = (extra: Partial<Conversation> = {}) => () => {
    db.conversations.unshift(groupChat(extra));
    db.messages.cvg = [];
  };

  it('tiêu đề ghi số thành viên; người tạo thấy nút Xoá ở người khác; xoá có hỏi lại → tin hệ thống', async () => {
    const { user } = await openChat(seedGroup(), 'Hội bạn thân');
    expect(screen.getByText('3 thành viên')).toBeTruthy();
    await openMenuItem(user, 'Thành viên nhóm');
    const dialog = await screen.findByRole('dialog', { name: 'Thành viên nhóm chat' });
    expect(within(dialog).getByText('Người tạo nhóm')).toBeTruthy();
    expect(within(dialog).getByText('Trần Xuân Hoàng (Bạn)')).toBeTruthy();
    expect(within(dialog).getAllByRole('button', { name: 'Xoá' })).toHaveLength(2);

    await user.click(within(within(dialog).getByText('Người Lạ').closest('li') as HTMLElement).getByRole('button', { name: 'Xoá' }));
    await confirmDialog(user);
    await waitFor(() => expect(within(dialog).queryByText('Người Lạ')).toBeNull());
    expect(lastCall('DELETE', '/messages/conversations/cvg/members/s1')).toBeTruthy();
    expect(await screen.findByText(/đã xoá Người Lạ khỏi nhóm\./)).toBeTruthy();
    expect(screen.getByText('2 thành viên')).toBeTruthy();
  });

  it('thêm bạn bè chưa có trong nhóm', async () => {
    const { user } = await openChat(seedGroup(), 'Hội bạn thân');
    await openMenuItem(user, 'Thành viên nhóm');
    const dialog = await screen.findByRole('dialog', { name: 'Thành viên nhóm chat' });
    await user.click(within(dialog).getByRole('button', { name: '+ Thêm người' }));
    expect(within(dialog).queryByText('Bạn Một', { selector: 'label *, label' })).toBeNull(); // đã ở trong nhóm thì không chọn lại được
    await user.click(within(dialog).getByText('Bạn Hai'));
    await user.click(within(dialog).getByRole('button', { name: 'Thêm (1)' }));
    await waitFor(() => expect(lastCall('POST', '/messages/conversations/cvg/members')?.body).toEqual({ userIds: ['f2'] }));
    expect(await within(dialog).findByText('Bạn Hai')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'Thêm (1)' })).toBeNull();
  });

  it('không phải người tạo thì không có nút Xoá; bạn bè đều đã trong nhóm thì báo; Huỷ quay lại', async () => {
    const seed = seedGroup({
      createdById: 'f1',
      participants: [makeUser('u1', 'Trần Xuân Hoàng'), makeUser('f1', 'Bạn Một'), makeUser('f2', 'Bạn Hai')],
    });
    const { user } = await openChat(seed, 'Hội bạn thân');
    await openMenuItem(user, 'Thành viên nhóm');
    const dialog = await screen.findByRole('dialog', { name: 'Thành viên nhóm chat' });
    expect(within(dialog).queryByRole('button', { name: 'Xoá' })).toBeNull();
    await user.click(within(dialog).getByRole('button', { name: '+ Thêm người' }));
    expect(within(dialog).getByText('Bạn bè của bạn đều đã ở trong nhóm.')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Huỷ' }));
    expect(within(dialog).getByRole('button', { name: '+ Thêm người' })).toBeTruthy();
  });

  it('chat chung của nhóm: không thêm / xoá người, không có "Rời nhóm"', async () => {
    const { user } = await openChat(seedGroup({ groupId: 'g1' }), 'Hội bạn thân');
    await user.click(screen.getByRole('button', { name: 'Tuỳ chọn' }));
    expect(screen.queryByRole('button', { name: 'Rời nhóm' })).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Thành viên nhóm' }));
    const dialog = await screen.findByRole('dialog', { name: 'Thành viên nhóm chat' });
    expect(within(dialog).queryByRole('button', { name: '+ Thêm người' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Xoá' })).toBeNull();
  });

  it('đổi tên và ảnh nhóm: chưa đổi gì thì nút Lưu khoá; lưu xong tiêu đề đổi theo', async () => {
    const { user } = await openChat(seedGroup(), 'Hội bạn thân');
    await openMenuItem(user, 'Đổi tên, ảnh nhóm');
    const dialog = await screen.findByRole('dialog', { name: 'Tuỳ chỉnh nhóm chat' });
    const save = within(dialog).getByRole('button', { name: 'Lưu' }) as HTMLButtonElement;
    expect(save.disabled).toBe(true);

    await user.upload(dialog.querySelector('input[type=file]') as HTMLInputElement, new File(['x'], 'nhom-moi.png', { type: 'image/png' }));
    await waitFor(() => expect(dialog.querySelector('img[src="/uploads/nhom-moi.png"]')).toBeTruthy());
    const name = within(dialog).getByRole('textbox', { name: 'Tên nhóm' });
    await user.clear(name);
    await user.type(name, 'Hội đi phượt');
    await user.click(save);
    await waitFor(() => expect(lastCall('PATCH', '/messages/conversations/cvg')?.body).toEqual({ name: 'Hội đi phượt', avatar: '/uploads/nhom-moi.png' }));
    expect(screen.queryByRole('dialog', { name: 'Tuỳ chỉnh nhóm chat' })).toBeNull();
    expect(await screen.findByText('Hội đi phượt', { selector: 'div.font-semibold' })).toBeTruthy();
  });

  it('rời nhóm: hỏi lại → cửa sổ đóng, nhóm biến khỏi danh sách chat; bấm "Huỷ" thì ở lại', async () => {
    const { user } = await openChat(seedGroup(), 'Hội bạn thân');
    await openMenuItem(user, 'Rời nhóm');
    await user.click(within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Huỷ' }));
    expect(screen.getByPlaceholderText('Nhập tin nhắn...')).toBeTruthy();

    await openMenuItem(user, 'Rời nhóm');
    await confirmDialog(user);
    expect(await screen.findByText('Bạn đã rời nhóm chat.')).toBeTruthy();
    expect(screen.queryByPlaceholderText('Nhập tin nhắn...')).toBeNull();
    await user.click(screen.getByRole('button', { name: 'Tin nhắn' }));
    await screen.findByText('Bạn: Chào bạn');
    expect(screen.queryByText('Hội bạn thân')).toBeNull();
  });

  it('chat 1-1 không có mục quản lý nhóm', async () => {
    const { user } = await openChat();
    await user.click(screen.getByRole('button', { name: 'Tuỳ chọn' }));
    expect(screen.queryByRole('button', { name: 'Thành viên nhóm' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Rời nhóm' })).toBeNull();
  });
});

describe('Sự kiện realtime của cuộc trò chuyện', () => {
  it('được thêm vào một nhóm chat mới → nhóm hiện ở danh sách chat', async () => {
    const { user } = renderApp('/');
    await feedLoaded();
    act(() => serverEmit('conversation:update', { conversation: groupChat({ id: 'cvnew', name: 'Nhóm vừa thêm tôi', unreadCount: 5 }) }));
    await user.click(screen.getByRole('button', { name: 'Tin nhắn' }));
    const row = (await screen.findByText('Nhóm vừa thêm tôi')).closest('button') as HTMLElement;
    expect(within(row).queryByText('5')).toBeNull(); // chưa đọc gì thì không tính là có tin chưa đọc
  });

  it('người khác ghim tin → thanh ghim hiện; bị xoá khỏi nhóm → cửa sổ đóng, nhóm biến khỏi danh sách', async () => {
    const seed = () => {
      db.conversations.unshift(groupChat());
      db.messages.cvg = [message('g1', 'Tin trong nhóm', { conversationId: 'cvg' })];
    };
    await openChat(seed, 'Hội bạn thân');
    const pinnedMessage = { id: 'g1', senderId: 'f1', senderName: 'Bạn Một', content: 'Tin trong nhóm', hasAttachment: false, isRecalled: false };
    act(() => serverEmit('conversation:update', { conversation: groupChat({ pinnedMessage }) }));
    expect(await screen.findByRole('button', { name: 'Tin nhắn đang ghim' })).toBeTruthy();

    act(() => serverEmit('conversation:remove', { conversationId: 'cvg' }));
    await waitFor(() => expect(screen.queryByText('Tin trong nhóm')).toBeNull());
    expect(screen.queryByPlaceholderText('Nhập tin nhắn...')).toBeNull();
  });
});

describe('Ghi âm', () => {
  /** Giả lập micro + MediaRecorder: stop() phát sự kiện dữ liệu rồi onstop như trình duyệt thật. */
  function stubRecorder({ denied = false } = {}) {
    const track = { stop: vi.fn() };
    const getUserMedia = denied ? vi.fn().mockRejectedValue(new Error('NotAllowed')) : vi.fn().mockResolvedValue({ getTracks: () => [track] });
    Object.defineProperty(navigator, 'mediaDevices', { value: { getUserMedia }, configurable: true });
    class FakeRecorder {
      state = 'inactive';
      mimeType = 'audio/webm';
      ondataavailable: ((event: { data: Blob }) => void) | null = null;
      onstop: (() => void) | null = null;
      start() {
        this.state = 'recording';
      }
      stop() {
        this.state = 'inactive';
        this.ondataavailable?.({ data: new Blob(['voice'], { type: 'audio/webm' }) });
        this.onstop?.();
      }
    }
    vi.stubGlobal('MediaRecorder', FakeRecorder);
    return { track, getUserMedia };
  }

  it('bấm micro → thanh đang ghi đếm giây; bấm Gửi → tải lên và gửi tin thoại, tắt micro', async () => {
    const { track } = stubRecorder();
    const { user } = await openChat();
    await user.click(screen.getByRole('button', { name: 'Ghi âm' }));
    expect(await screen.findByText('Đang ghi âm 0:00')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Gửi ghi âm' }));
    await waitFor(() =>
      expect(lastCall('POST', '/messages/conversations/cv1/messages')?.body).toMatchObject({ content: '', attachments: [{ type: 'audio' }] })
    );
    expect(track.stop).toHaveBeenCalled();
    expect(await screen.findByLabelText('Tin nhắn thoại')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Ghi âm' })).toBeTruthy();
  });

  it('đồng hồ chạy theo giây và đủ 60 giây thì tự gửi', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    try {
      stubRecorder();
      const { user } = await openChat();
      await user.click(screen.getByRole('button', { name: 'Ghi âm' }));
      await act(async () => {
        vi.advanceTimersByTime(5000);
      });
      expect(screen.getByText('Đang ghi âm 0:05')).toBeTruthy();
      await act(async () => {
        vi.advanceTimersByTime(56_000);
      });
      await waitFor(() => expect(lastCall('POST', '/messages/conversations/cv1/messages')?.body).toMatchObject({ attachments: [{ type: 'audio' }] }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('bấm Huỷ → không gửi gì; đang trả lời thì tin thoại gửi kèm trích dẫn', async () => {
    stubRecorder();
    const { user } = await openChat();
    await user.click(screen.getByRole('button', { name: 'Ghi âm' }));
    await user.click(await screen.findByRole('button', { name: 'Huỷ ghi âm' }));
    expect(screen.getByRole('button', { name: 'Ghi âm' })).toBeTruthy();
    expect(lastCall('POST', '/messages/conversations/cv1/messages')).toBeUndefined();

    await user.click(within(bubbleOf('Xin chào')).getByRole('button', { name: 'Trả lời tin nhắn' }));
    await user.click(screen.getByRole('button', { name: 'Ghi âm' }));
    await user.click(await screen.findByRole('button', { name: 'Gửi ghi âm' }));
    await waitFor(() => expect(lastCall('POST', '/messages/conversations/cv1/messages')?.body).toMatchObject({ replyToId: 'm1' }));
  });

  it('trình duyệt không hỗ trợ / không cho dùng micro / tải lên lỗi → báo lỗi rõ ràng', async () => {
    Object.defineProperty(navigator, 'mediaDevices', { value: undefined, configurable: true });
    const { user } = await openChat();
    await user.click(screen.getByRole('button', { name: 'Ghi âm' }));
    expect((await screen.findByRole('alert')).textContent).toContain('Trình duyệt này không hỗ trợ ghi âm.');

    stubRecorder({ denied: true });
    await user.click(screen.getByRole('button', { name: 'Ghi âm' }));
    expect(await screen.findByText(/Không dùng được micro/)).toBeTruthy();

    stubRecorder();
    db.failNext.add('POST /upload');
    await user.click(screen.getByRole('button', { name: 'Ghi âm' }));
    await user.click(await screen.findByRole('button', { name: 'Gửi ghi âm' }));
    expect(await screen.findByText('Tải tệp lỗi giả lập')).toBeTruthy();
    expect(lastCall('POST', '/messages/conversations/cv1/messages')).toBeUndefined();
  });

  it('đóng cửa sổ chat khi đang ghi → huỷ bản ghi, tắt micro, không gửi', async () => {
    const { track } = stubRecorder();
    const { user } = await openChat();
    await user.click(screen.getByRole('button', { name: 'Ghi âm' }));
    await screen.findByText('Đang ghi âm 0:00');
    await user.click(screen.getAllByRole('button', { name: 'Đóng cuộc trò chuyện' })[0]);
    expect(track.stop).toHaveBeenCalled();
    expect(lastCall('POST', '/messages/conversations/cv1/messages')).toBeUndefined();
  });
});
