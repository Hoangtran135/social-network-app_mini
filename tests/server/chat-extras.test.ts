import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';
import { io as connect, Socket } from 'socket.io-client';
import type { Express } from 'express';
import { setupSocketServer } from '../../server/socketServer';
import { ConversationModel } from '../../server/models/Conversation';
import { MessageModel } from '../../server/models/Message';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, bogusId, TestUser } from './helpers';

// Chat (phần thêm): trả lời một tin, sửa, ghim, tìm trong cuộc trò chuyện, kho ảnh / tệp, tắt thông báo,
// quản lý nhóm chat (đổi tên / ảnh, thêm / xoá thành viên, rời nhóm), gửi ghi âm.

let app: Express;
let server: http.Server;
let url: string;
const sockets: Socket[] = [];

beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
  server = http.createServer(app);
  setupSocketServer(server);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  sockets.forEach((s) => s.disconnect());
  await new Promise((resolve) => server.close(resolve));
  await disconnectTestDb();
});

const settle = (ms = 250) => new Promise((r) => setTimeout(r, ms));

/** Mở kết nối realtime cho `user` và ghi lại các sự kiện nhận được. */
async function listen(user: TestUser, events: string[]) {
  const socket = connect(url, { auth: { token: user.token }, transports: ['websocket'], forceNew: true });
  sockets.push(socket);
  const got: Record<string, any[]> = Object.fromEntries(events.map((e) => [e, []])); // eslint-disable-line @typescript-eslint/no-explicit-any
  events.forEach((e) => socket.on(e, (payload) => got[e].push(payload)));
  await new Promise<void>((resolve, reject) => {
    socket.on('connect', () => resolve());
    socket.on('connect_error', reject);
  });
  await settle(80);
  return got;
}

const base = (conversationId: string) => `/api/messages/conversations/${conversationId}`;
const chat = async (a: TestUser, b: TestUser) =>
  (await as(app, a).post('/api/messages/conversations').send({ participantId: b.id })).body.conversation.id as string;
const groupChat = async (owner: TestUser, members: TestUser[], name = 'Nhóm bạn') =>
  (await as(app, owner).post('/api/messages/conversations').send({ participantIds: members.map((m) => m.id), name })).body.conversation
    .id as string;
const send = async (user: TestUser, conversationId: string, data: Record<string, unknown> = {}) =>
  as(app, user).post(`${base(conversationId)}/messages`).send({ content: 'xin chào', ...data });

describe('Trả lời một tin nhắn', () => {
  it('tin trả lời kèm trích dẫn tin gốc (người gửi, nội dung); đọc lại danh sách vẫn có trích dẫn', async () => {
    const a = await signUp(app, 'An');
    const b = await signUp(app, 'Bình');
    const conversation = await chat(a, b);
    const original = (await send(a, conversation, { content: 'Mai đi cà phê không?' })).body.message;
    const reply = await send(b, conversation, { content: 'Đi chứ!', replyToId: original.id });
    expect(reply.status).toBe(200);
    expect(reply.body.message.replyTo).toMatchObject({ id: original.id, senderId: a.id, content: 'Mai đi cà phê không?', isRecalled: false });

    const list = (await as(app, a).get(`${base(conversation)}/messages`)).body.messages;
    expect(list[1].replyTo.senderName).toBeTruthy();
  });

  it('trả lời tin ở cuộc trò chuyện khác hoặc tin không tồn tại → 404', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const c = await signUp(app);
    const first = await chat(a, b);
    const second = await chat(a, c);
    const elsewhere = (await send(a, second)).body.message;
    expect((await send(a, first, { replyToId: elsewhere.id })).status).toBe(404);
    expect((await send(a, first, { replyToId: bogusId })).body.error).toBe('Không tìm thấy tin nhắn được trả lời.');
  });

  it('tin gốc bị thu hồi → trích dẫn không còn nội dung, ghi rõ đã thu hồi', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const conversation = await chat(a, b);
    const original = (await send(a, conversation, { content: 'bí mật', attachments: [{ type: 'image', url: '/uploads/a.png', name: 'a.png' }] })).body
      .message;
    await send(b, conversation, { content: 'ok', replyToId: original.id });
    await as(app, a).delete(`${base(conversation)}/messages/${original.id}`);
    const list = (await as(app, b).get(`${base(conversation)}/messages`)).body.messages;
    expect(list[1].replyTo).toMatchObject({ content: '', hasAttachment: false, isRecalled: true });
  });
});

describe('Sửa tin nhắn', () => {
  it('sửa tin của mình → nội dung mới và có editedAt; người kia nhận sự kiện cập nhật', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const conversation = await chat(a, b);
    const message = (await send(a, conversation, { content: 'Hẹn 7h' })).body.message;
    const got = await listen(b, ['message:update']);
    const res = await as(app, a).patch(`${base(conversation)}/messages/${message.id}`).send({ content: 'Hẹn 8h nhé' });
    expect(res.status).toBe(200);
    expect(res.body.message.content).toBe('Hẹn 8h nhé');
    expect(res.body.message.editedAt).toBeTruthy();
    await settle();
    expect(got['message:update'].some((p) => p.message?.content === 'Hẹn 8h nhé')).toBe(true);
  });

  it('không sửa được tin của người khác (403), tin đã thu hồi (400), nội dung trống (400), tin không tồn tại (404)', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const conversation = await chat(a, b);
    const message = (await send(a, conversation)).body.message;
    const edit = (user: TestUser, id: string, content = 'mới') => as(app, user).patch(`${base(conversation)}/messages/${id}`).send({ content });
    expect((await edit(b, message.id)).status).toBe(403);
    expect((await edit(a, message.id, '')).status).toBe(400);
    expect((await edit(a, bogusId)).status).toBe(404);
    await as(app, a).delete(`${base(conversation)}/messages/${message.id}`);
    expect((await edit(a, message.id)).body.error).toBe('Không thể sửa tin nhắn này.');
  });
});

describe('Ghim tin nhắn', () => {
  it('ghim → cuộc trò chuyện có tin ghim + tin hệ thống; ghim lại lần nữa = bỏ ghim', async () => {
    const a = await signUp(app, 'Chi');
    const b = await signUp(app);
    const conversation = await chat(a, b);
    const message = (await send(a, conversation, { content: 'Địa chỉ: 12 Lê Lợi' })).body.message;
    const got = await listen(b, ['conversation:update']);

    const pinned = await as(app, a).post(`${base(conversation)}/messages/${message.id}/pin`);
    expect(pinned.status).toBe(200);
    expect(pinned.body.conversation.pinnedMessage).toMatchObject({ id: message.id, content: 'Địa chỉ: 12 Lê Lợi' });
    expect(pinned.body.systemMessage.content).toMatch(/đã ghim một tin nhắn\.$/);
    await settle();
    expect(got['conversation:update'].at(-1).conversation.pinnedMessage.id).toBe(message.id);

    const list = (await as(app, b).get('/api/messages/conversations')).body.conversations;
    expect(list.find((c: { id: string }) => c.id === conversation).pinnedMessage.id).toBe(message.id);

    const unpinned = await as(app, b).post(`${base(conversation)}/messages/${message.id}/pin`);
    expect(unpinned.body.conversation.pinnedMessage).toBeUndefined();
    expect(unpinned.body.systemMessage.content).toMatch(/đã bỏ ghim một tin nhắn\.$/);
  });

  it('thu hồi tin đang ghim → bỏ ghim luôn và báo cho người kia', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const conversation = await chat(a, b);
    const message = (await send(a, conversation)).body.message;
    await as(app, a).post(`${base(conversation)}/messages/${message.id}/pin`);
    const got = await listen(b, ['conversation:update']);
    await as(app, a).delete(`${base(conversation)}/messages/${message.id}`);
    await settle();
    expect((await ConversationModel.findById(conversation))!.pinnedMessage).toBeUndefined();
    expect(got['conversation:update'].at(-1).conversation.pinnedMessage).toBeUndefined();
  });

  it('thu hồi tin KHÔNG được ghim thì tin đang ghim giữ nguyên', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const conversation = await chat(a, b);
    const pinnedMessage = (await send(a, conversation, { content: 'ghim' })).body.message;
    const other = (await send(a, conversation, { content: 'khác' })).body.message;
    await as(app, a).post(`${base(conversation)}/messages/${pinnedMessage.id}/pin`);
    await as(app, a).delete(`${base(conversation)}/messages/${other.id}`);
    expect(String((await ConversationModel.findById(conversation))!.pinnedMessage)).toBe(pinnedMessage.id);
  });

  it('không ghim được tin đã thu hồi / tin hệ thống (400) hay tin không tồn tại (404)', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const conversation = await chat(a, b);
    const message = (await send(a, conversation)).body.message;
    await as(app, a).delete(`${base(conversation)}/messages/${message.id}`);
    expect((await as(app, a).post(`${base(conversation)}/messages/${message.id}/pin`)).body.error).toBe('Không thể ghim tin nhắn này.');
    expect((await as(app, a).post(`${base(conversation)}/messages/${bogusId}/pin`)).status).toBe(404);
    const system = (await as(app, a).patch(`${base(conversation)}/theme`).send({ color: '#7c3aed' })).body.systemMessage;
    expect((await as(app, a).post(`${base(conversation)}/messages/${system.id}/pin`)).status).toBe(400);
  });
});

describe('Tìm tin nhắn trong cuộc trò chuyện', () => {
  it('tìm không phân biệt hoa thường, mới nhất trước; bỏ tin đã thu hồi và tin "xoá với tôi"', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const conversation = await chat(a, b);
    await send(a, conversation, { content: 'Hẹn ở Quán Cà Phê' });
    const recalled = (await send(a, conversation, { content: 'cà phê sữa' })).body.message;
    const hidden = (await send(b, conversation, { content: 'cà phê đen' })).body.message;
    await send(b, conversation, { content: 'trà đá' });
    await send(b, conversation, { content: 'Cà phê nhé' });
    await as(app, a).delete(`${base(conversation)}/messages/${recalled.id}`);
    await as(app, a).post(`${base(conversation)}/messages/${hidden.id}/delete-for-me`);

    const res = await as(app, a).get(`${base(conversation)}/messages/search?q=${encodeURIComponent('cà phê')}`);
    expect(res.body.messages.map((m: { content: string }) => m.content)).toEqual(['Cà phê nhé', 'Hẹn ở Quán Cà Phê']);
  });

  it('từ khoá trống → danh sách rỗng; ký tự đặc biệt không làm lỗi', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const conversation = await chat(a, b);
    await send(a, conversation, { content: 'giá (100k)' });
    expect((await as(app, a).get(`${base(conversation)}/messages/search?q=%20`)).body.messages).toEqual([]);
    expect((await as(app, a).get(`${base(conversation)}/messages/search`)).body.messages).toEqual([]);
    expect((await as(app, a).get(`${base(conversation)}/messages/search?q=${encodeURIComponent('(100k)')}`)).body.messages).toHaveLength(1);
  });

  it('người ngoài cuộc trò chuyện không tìm được (403)', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const stranger = await signUp(app);
    const conversation = await chat(a, b);
    expect((await as(app, stranger).get(`${base(conversation)}/messages/search?q=a`)).status).toBe(403);
  });
});

describe('Kho ảnh, tệp, ghi âm', () => {
  it('liệt kê từng tệp đã gửi (mới nhất trước), kèm tên người gửi; bỏ tin đã thu hồi', async () => {
    const a = await signUp(app, 'Dung');
    const b = await signUp(app);
    const conversation = await chat(a, b);
    await send(a, conversation, {
      content: '',
      attachments: [
        { type: 'image', url: '/uploads/1.png', name: '1.png' },
        { type: 'file', url: '/uploads/b.pdf', name: 'b.pdf' },
      ],
    });
    const recalled = (await send(a, conversation, { content: '', attachments: [{ type: 'image', url: '/uploads/x.png', name: 'x.png' }] })).body.message;
    await send(b, conversation, { content: '', attachments: [{ type: 'audio', url: '/uploads/voice.webm', name: 'Ghi âm.webm' }] });
    await send(b, conversation, { content: 'chỉ có chữ' });
    await as(app, a).delete(`${base(conversation)}/messages/${recalled.id}`);

    const media = (await as(app, a).get(`${base(conversation)}/media`)).body.media;
    expect(media.map((m: { url: string }) => m.url)).toEqual(['/uploads/voice.webm', '/uploads/1.png', '/uploads/b.pdf']);
    expect(media[1]).toMatchObject({ type: 'image', name: '1.png' });
    expect(media[1].senderName).toContain('Dung');
  });

  it('gửi ghi âm: tải tệp âm thanh lên được (kể cả kiểu có ";codecs=")', async () => {
    const a = await signUp(app);
    const res = await as(app, a)
      .post('/api/upload')
      .attach('file', Buffer.from('voice'), { filename: 'ghi-am.webm', contentType: 'audio/webm;codecs=opus' });
    expect(res.status).toBe(200);
    expect(res.body.url).toMatch(/^\/uploads\//);
  });
});

describe('Tắt thông báo', () => {
  it('tắt rồi bật lại: chỉ áp dụng cho mình', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const conversation = await chat(a, b);
    expect((await as(app, a).post(`${base(conversation)}/mute`).send({ muted: true })).body.muted).toBe(true);
    let list = (await as(app, a).get('/api/messages/conversations')).body.conversations;
    expect(list.find((c: { id: string }) => c.id === conversation).mutedBy).toEqual([a.id]);
    await as(app, a).post(`${base(conversation)}/mute`).send({ muted: false });
    list = (await as(app, a).get('/api/messages/conversations')).body.conversations;
    expect(list.find((c: { id: string }) => c.id === conversation).mutedBy).toEqual([]);
  });

  it('thiếu muted → 400', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const conversation = await chat(a, b);
    expect((await as(app, a).post(`${base(conversation)}/mute`).send({})).status).toBe(400);
  });
});

describe('Quản lý nhóm chat', () => {
  it('tạo nhóm → người tạo được ghi nhận; đổi tên và ảnh nhóm có tin hệ thống', async () => {
    const a = await signUp(app, 'Giang');
    const b = await signUp(app);
    const c = await signUp(app);
    const conversation = await groupChat(a, [b, c]);
    const renamed = await as(app, b).patch(base(conversation)).send({ name: 'Hội đi phượt' });
    expect(renamed.body.conversation).toMatchObject({ name: 'Hội đi phượt', createdById: a.id });
    expect(renamed.body.systemMessage.content).toMatch(/đã đổi tên nhóm thành "Hội đi phượt"\.$/);
    const newAvatar = await as(app, c).patch(base(conversation)).send({ avatar: '/uploads/nhom.png' });
    expect(newAvatar.body.conversation.avatar).toBe('/uploads/nhom.png');
    expect(newAvatar.body.systemMessage.content).toMatch(/đã đổi ảnh nhóm\.$/);
    expect((await as(app, a).patch(base(conversation)).send({})).body.error).toBe('Chưa có gì để thay đổi.');
  });

  it('chat 1-1 không đổi tên / thêm người / rời nhóm được (400)', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const c = await signUp(app);
    const conversation = await chat(a, b);
    expect((await as(app, a).patch(base(conversation)).send({ name: 'x' })).body.error).toBe('Chỉ nhóm chat mới có chức năng này.');
    expect((await as(app, a).post(`${base(conversation)}/members`).send({ userIds: [c.id] })).status).toBe(400);
    expect((await as(app, a).post(`${base(conversation)}/leave`)).status).toBe(400);
  });

  it('thêm thành viên: người mới nhận được cuộc trò chuyện; người đã có / không tồn tại / bị chặn bị từ chối', async () => {
    const a = await signUp(app, 'Hà');
    const b = await signUp(app);
    const c = await signUp(app);
    const d = await signUp(app, 'Khoa');
    const blocker = await signUp(app);
    const conversation = await groupChat(a, [b, c]);
    const got = await listen(d, ['conversation:update']);

    const added = await as(app, b).post(`${base(conversation)}/members`).send({ userIds: [d.id, d.id] });
    expect(added.status).toBe(200);
    expect(added.body.conversation.participants).toHaveLength(4);
    expect(added.body.systemMessage.content).toContain('Khoa');
    await settle();
    expect(got['conversation:update'].at(-1).conversation.id).toBe(conversation);

    expect((await as(app, a).post(`${base(conversation)}/members`).send({ userIds: [b.id] })).body.error).toBe('Những người này đã ở trong nhóm chat.');
    expect((await as(app, a).post(`${base(conversation)}/members`).send({ userIds: [bogusId] })).status).toBe(404);
    await as(app, blocker).post(`/api/users/${a.id}/block`);
    expect((await as(app, a).post(`${base(conversation)}/members`).send({ userIds: [blocker.id] })).status).toBe(403);
  });

  it('chỉ người tạo xoá được thành viên; người bị xoá nhận "conversation:remove" và không còn xem được', async () => {
    const a = await signUp(app, 'Lan');
    const b = await signUp(app, 'Minh');
    const c = await signUp(app);
    const conversation = await groupChat(a, [b, c]);
    expect((await as(app, b).delete(`${base(conversation)}/members/${c.id}`)).body.error).toBe('Chỉ người tạo nhóm chat mới xoá được thành viên.');
    expect((await as(app, a).delete(`${base(conversation)}/members/${a.id}`)).status).toBe(400);

    const got = await listen(b, ['conversation:remove']);
    const removed = await as(app, a).delete(`${base(conversation)}/members/${b.id}`);
    expect(removed.status).toBe(200);
    expect(removed.body.systemMessage.content).toMatch(/đã xoá .*Minh.* khỏi nhóm\.$/);
    await settle();
    expect(got['conversation:remove']).toEqual([{ conversationId: conversation }]);
    expect((await as(app, b).get(`${base(conversation)}/messages`)).status).toBe(403);
    expect((await as(app, a).delete(`${base(conversation)}/members/${b.id}`)).status).toBe(404);
  });

  it('người tạo rời nhóm → quyền chuyển cho người còn lại; người cuối cùng rời → nhóm chat và tin nhắn bị xoá', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const c = await signUp(app);
    const conversation = await groupChat(a, [b, c]);
    await as(app, a).post(`${base(conversation)}/mute`).send({ muted: true });
    expect((await as(app, a).post(`${base(conversation)}/leave`)).body).toEqual({ ok: true });
    const afterOwnerLeft = await ConversationModel.findById(conversation);
    expect(String(afterOwnerLeft!.createdBy)).toBe(b.id);
    expect(afterOwnerLeft!.mutedBy).toHaveLength(0);

    await as(app, b).post(`${base(conversation)}/leave`);
    await as(app, c).post(`${base(conversation)}/leave`);
    expect(await ConversationModel.findById(conversation)).toBeNull();
    expect(await MessageModel.countDocuments({ conversation })).toBe(0);
  });

  it('chat chung của nhóm / trang: không thêm, xoá thành viên bằng tay được', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const c = await signUp(app);
    const d = await signUp(app);
    const conversation = await groupChat(a, [b, c]);
    await ConversationModel.updateOne({ _id: conversation }, { group: bogusId });
    const message = 'Thành viên của cuộc trò chuyện này do nhóm quản lý.';
    expect((await as(app, a).post(`${base(conversation)}/members`).send({ userIds: [d.id] })).body.error).toBe(message);
    expect((await as(app, a).delete(`${base(conversation)}/members/${b.id}`)).body.error).toBe(message);
  });
});
