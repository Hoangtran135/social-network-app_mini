import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import fs from 'fs';
import http from 'http';
import path from 'path';
import type { AddressInfo } from 'net';
import { io as connect, Socket } from 'socket.io-client';
import request from 'supertest';
import type { Express } from 'express';
import { resetPresence, setupSocketServer } from '../../server/socketServer';
import { GroupEventModel } from '../../server/models/GroupEvent';
import { GroupMemberModel } from '../../server/models/GroupMember';
import { FriendRequestModel } from '../../server/models/FriendRequest';
import { FriendshipModel } from '../../server/models/Friendship';
import { MessageModel } from '../../server/models/Message';
import { NotificationModel } from '../../server/models/Notification';
import { PageReviewModel } from '../../server/models/PageReview';
import { PostModel } from '../../server/models/Post';
import { StoryModel } from '../../server/models/Story';
import { CommentModel } from '../../server/models/Comment';
import { UserModel } from '../../server/models/User';
import * as email from '../../server/services/email';
import { as, befriend, bogusId, buildApp, connectTestDb, createPost, disconnectTestDb, signUp, SIGN_UP_EXTRA, TestUser } from './helpers';

// Test cho các lỗi tìm thấy khi rà soát toàn bộ dự án. Mỗi test mô tả đúng một lỗi đã từng có:
// bảo mật (upload, link đặt lại mật khẩu, đổi mật khẩu), quan hệ chặn, tin nhắn, bình luận, phân trang, xoá sót dữ liệu.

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

const signUpMany = (count: number) => Promise.all(Array.from({ length: count }, () => signUp(app)));
const block = (a: TestUser, b: TestUser) => as(app, a).post(`/api/users/${b.id}/block`);

/** Mở kết nối realtime và ghi lại các sự kiện nhận được. */
async function listen(user: Pick<TestUser, 'token'>, events: string[]) {
  const socket = connect(url, { auth: { token: user.token }, transports: ['websocket'], forceNew: true, reconnection: false });
  sockets.push(socket);
  const received: Record<string, unknown[]> = Object.fromEntries(events.map((e) => [e, []]));
  events.forEach((e) => socket.on(e, (payload) => received[e].push(payload)));
  await new Promise<void>((resolve, reject) => {
    socket.on('connect', () => resolve());
    socket.on('connect_error', reject);
  });
  await new Promise((r) => setTimeout(r, 60));
  return Object.assign(received, { socket });
}
const settle = () => new Promise((r) => setTimeout(r, 250));

describe('Upload: đuôi tệp do server quyết định', () => {
  const uploaded: string[] = [];
  afterAll(() => uploaded.forEach((file) => fs.rmSync(path.join(process.cwd(), file), { force: true })));

  it.each([
    ['trang.html', 'image/png', '.png'],
    ['script.svg', 'image/jpeg', '.jpg'],
    ['khong-duoi', 'image/webp', '.webp'],
    ['phim.MOV', 'video/quicktime', '.mov'],
  ])('%s gửi kèm kiểu %s → lưu với đuôi %s', async (filename, contentType, extension) => {
    const user = await signUp(app);
    const res = await as(app, user).post('/api/upload').attach('file', Buffer.from('<script>alert(1)</script>'), { filename, contentType });
    expect(res.status).toBe(200);
    uploaded.push(res.body.url);
    expect(path.extname(res.body.url)).toBe(extension);
    const served = await request(app).get(res.body.url);
    expect(served.headers['content-type']).not.toMatch(/html|svg|javascript/);
  });

  it('tên tệp tiếng Việt có dấu được giữ nguyên (hiện trong khung chat)', async () => {
    const user = await signUp(app);
    const res = await as(app, user).post('/api/upload').attach('file', Buffer.from('video'), { filename: 'Kỷ niệm Đà Lạt.mp4', contentType: 'video/mp4' });
    uploaded.push(res.body.url);
    expect(res.body.name).toBe('Kỷ niệm Đà Lạt.mp4');
  });

  it('từ chối tệp thì nói rõ lý do bằng tiếng Việt: sai loại, quá 20 MB, sai tên trường', async () => {
    const user = await signUp(app);
    const send = (field: string, content: Buffer, filename: string, contentType: string) => as(app, user).post('/api/upload').attach(field, content, { filename, contentType });
    const wrongType = await send('file', Buffer.from('x'), 'bao-cao.pdf', 'application/pdf');
    const tooBig = await send('file', Buffer.alloc(20 * 1024 * 1024 + 1), 'dai.mp4', 'video/mp4');
    const wrongField = await send('khac', Buffer.from('x'), 'a.png', 'image/png');
    expect([wrongType.status, tooBig.status, wrongField.status]).toEqual([400, 400, 400]);
    expect(wrongType.body.error).toMatch(/^Loại tệp không được hỗ trợ/);
    expect(tooBig.body.error).toBe('Tệp quá lớn, tối đa 20 MB.');
    expect(wrongField.body.error).toBe('Không có tệp hợp lệ.');
  });
});

describe('Liên kết trong email luôn trỏ về địa chỉ thật của trang', () => {
  const before = process.env.CORS_ORIGIN;
  afterEach(() => {
    vi.restoreAllMocks();
    if (before === undefined) delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN = before;
  });

  it('quên mật khẩu với header Origin giả → link vẫn là địa chỉ đã cấu hình', async () => {
    const user = await signUp(app);
    process.env.CORS_ORIGIN = 'https://that.vn, https://www.that.vn';
    const sent = vi.spyOn(email, 'sendPasswordResetEmail').mockResolvedValue();
    const ask = (origin?: string) => {
      const req = request(app).post('/api/auth/forgot-password').send({ email: user.email });
      return origin ? req.set('Origin', origin) : req;
    };
    await ask('https://ke-xau.example');
    await ask(); // không có Origin: cũng không được lấy theo header Host
    await ask('https://www.that.vn'); // địa chỉ nằm trong danh sách → dùng đúng nó
    expect(sent.mock.calls.map(([, link]) => new URL(link).origin)).toEqual(['https://that.vn', 'https://that.vn', 'https://www.that.vn']);
  });

  it('chưa cấu hình (chạy thử ở máy) → dùng địa chỉ đang mở', async () => {
    const user = await signUp(app);
    delete process.env.CORS_ORIGIN;
    const sent = vi.spyOn(email, 'sendPasswordResetEmail').mockResolvedValue();
    await request(app).post('/api/auth/forgot-password').set('Origin', 'http://localhost:3001').send({ email: user.email });
    await request(app).post('/api/auth/forgot-password').set('Host', 'localhost:3002').send({ email: user.email });
    expect(sent.mock.calls.map(([, link]) => new URL(link).origin)).toEqual(['http://localhost:3001', 'http://localhost:3002']);
  });
});

describe('Đổi mật khẩu thì các thiết bị khác bị đăng xuất', () => {
  it('token cũ hết dùng được, token mới trong phản hồi dùng tiếp được', async () => {
    const user = await signUp(app);
    const other = await listen(user, []);
    const res = await as(app, user).patch('/api/users/me/password').send({ currentPassword: user.password, newPassword: 'mat-khau-moi' });
    expect(res.status).toBe(200);
    expect((await as(app, user).get('/api/auth/me')).status).toBe(401);
    expect((await as(app, { token: res.body.token }).get('/api/auth/me')).status).toBe(200);
    await settle();
    expect(other.socket.connected).toBe(false); // kết nối realtime mở bằng token cũ cũng bị ngắt
    await expect(listen(user, [])).rejects.toThrow(/Phiên đăng nhập/);
    await expect(listen({ token: res.body.token }, [])).resolves.toBeDefined();
  });

  it('đặt lại mật khẩu qua email cũng đăng xuất mọi thiết bị', async () => {
    const user = await signUp(app);
    const sent = vi.spyOn(email, 'sendPasswordResetEmail').mockResolvedValue();
    await request(app).post('/api/auth/forgot-password').send({ email: user.email });
    const token = new URL(sent.mock.calls[0][1]).searchParams.get('token');
    vi.restoreAllMocks();
    expect((await request(app).post('/api/auth/reset-password').send({ email: user.email, token, password: 'mat-khau-moi' })).status).toBe(200);
    expect((await as(app, user).get('/api/auth/me')).status).toBe(401);
    const login = await request(app).post('/api/auth/login').send({ email: user.email, password: 'mat-khau-moi' });
    expect((await as(app, { token: login.body.token }).get('/api/auth/me')).status).toBe(200);
  });
});

describe('Tên đăng nhập không phân biệt hoa thường', () => {
  it('đã có "abc" thì không đăng ký được "ABC" (tránh giả danh)', async () => {
    const user = await signUp(app);
    const res = await request(app).post('/api/auth/register').send({ name: 'Giả', username: user.username.toUpperCase(), email: 'gia@test.vn', password: 'secret123', ...SIGN_UP_EXTRA });
    expect(res.status).toBe(409);
  });
});

describe('Đăng xuất khi còn mở ở thiết bị khác', () => {
  it('còn kết nối khác → vẫn online; hết kết nối → offline', async () => {
    const user = await signUp(app);
    const tab = await listen(user, []);
    await as(app, user).post('/api/auth/logout');
    expect((await UserModel.findById(user.id)).isOnline).toBe(true);
    tab.socket.disconnect();
    await settle();
    expect((await UserModel.findById(user.id)).isOnline).toBe(false);
  });
});

describe('Quan hệ chặn', () => {
  it('gắn thẻ trong bài viết: bỏ người không tồn tại và người có quan hệ chặn', async () => {
    const [me, friend, blocker] = await signUpMany(3);
    await block(blocker, me);
    const post = await createPost(app, me, { taggedUserIds: [friend.id, blocker.id, bogusId] });
    expect((post.taggedUsers as { id: string }[]).map((u) => u.id)).toEqual([friend.id]);
    expect(await NotificationModel.countDocuments({ user: { $in: [blocker.id, bogusId] } })).toBe(0);
  });

  it('gắn thẻ người không xem được bài: vẫn hiện tên nhưng không gửi thông báo mở ra trang lỗi', async () => {
    const [me, stranger, friend] = await signUpMany(3);
    await befriend(app, me, friend);
    await NotificationModel.deleteMany({});
    await createPost(app, me, { taggedUserIds: [stranger.id, friend.id], privacy: 'friends' });
    expect((await NotificationModel.find({})).map((n: { user: unknown }) => String(n.user))).toEqual([friend.id]);
  });

  it('gắn thẻ trong bình luận: người bị chặn / người không xem được bài không nhận nội dung bình luận', async () => {
    const [author, commenter, stranger, blocker] = await signUpMany(4);
    await befriend(app, author, commenter);
    await block(blocker, commenter);
    const [strangerEvents, blockerEvents] = [await listen(stranger, ['comment:new']), await listen(blocker, ['comment:new'])];

    const privatePost = await createPost(app, author, { privacy: 'friends' });
    const publicPost = await createPost(app, author);
    for (const post of [privatePost, publicPost]) await as(app, commenter).post('/api/comments').send({ postId: post.id, content: 'bí mật', taggedUserIds: [stranger.id, blocker.id] });
    await settle();
    expect(strangerEvents['comment:new']).toHaveLength(1); // chỉ bài công khai
    expect(blockerEvents['comment:new']).toEqual([]);
  });

  it('bài công khai mới không được đẩy tới người có quan hệ chặn với tác giả', async () => {
    const [author, blocked, blocker, normal] = await signUpMany(4);
    await block(author, blocked);
    await block(blocker, author);
    const [a, b, c] = [await listen(blocked, ['post:new', 'story:new']), await listen(blocker, ['post:new', 'story:new']), await listen(normal, ['post:new', 'story:new'])];
    await createPost(app, author);
    await as(app, author).post('/api/stories').send({ type: 'text', textContent: 'x' });
    await settle();
    expect([a, b, c].map((r) => [r['post:new'].length, r['story:new'].length])).toEqual([[0, 0], [0, 0], [1, 1]]);
  });

  it('danh sách bình luận không có bình luận của người có quan hệ chặn với mình', async () => {
    const [author, me, blocked] = await signUpMany(3);
    const post = await createPost(app, author);
    for (const user of [me, blocked]) await as(app, user).post('/api/comments').send({ postId: post.id, content: user.name });
    await block(me, blocked);
    const seenBy = async (user: TestUser) => (await as(app, user).get(`/api/comments?postId=${post.id}`)).body.comments.map((c: { content: string }) => c.content);
    expect(await seenBy(me)).toEqual([me.name]);
    expect(await seenBy(blocked)).toEqual([blocked.name]);
    expect(await seenBy(author)).toHaveLength(2);
  });

  it('chat: không tạo được nhóm có người đã chặn mình; không đổi biệt danh / màu / thả cảm xúc trong chat 1-1 đã bị chặn', async () => {
    const [me, other, third] = await signUpMany(3);
    const conv = (await as(app, me).post('/api/messages/conversations').send({ participantId: other.id })).body.conversation;
    const base = `/api/messages/conversations/${conv.id}`;
    const message = (await as(app, other).post(`${base}/messages`).send({ content: 'chào' })).body.message;
    await block(other, me);
    expect((await as(app, me).post('/api/messages/conversations').send({ participantIds: [other.id, third.id], name: 'Nhóm' })).status).toBe(403);
    expect((await as(app, me).patch(`${base}/nickname`).send({ userId: other.id, nickname: 'lời nhắn lách luật' })).status).toBe(403);
    expect((await as(app, me).patch(`${base}/theme`).send({ color: '#7c3aed' })).status).toBe(403);
    expect((await as(app, me).post(`${base}/messages/${message.id}/react`).send({ emoji: '👍' })).status).toBe(403);
    expect(await MessageModel.countDocuments({ conversation: conv.id })).toBe(1);
  });
});

describe('Tin nhắn', () => {
  const openChat = async (a: TestUser, b: TestUser) => (await as(app, a).post('/api/messages/conversations').send({ participantId: b.id })).body.conversation.id as string;

  it('hội thoại hơn 500 tin → tải 500 tin MỚI nhất, đúng thứ tự cũ → mới', async () => {
    const [a, b] = await signUpMany(2);
    const id = await openChat(a, b);
    const start = Date.now() - 1_000_000;
    await MessageModel.insertMany(Array.from({ length: 505 }, (_, i) => ({ conversation: id, sender: a.id, content: `tin ${i}`, createdAt: new Date(start + i * 1000) })));
    const { messages } = (await as(app, b).get(`/api/messages/conversations/${id}/messages`)).body;
    expect(messages).toHaveLength(500);
    expect(messages[0].content).toBe('tin 5');
    expect(messages.at(-1).content).toBe('tin 504');
  });

  it('không đặt được biệt danh cho người ngoài cuộc trò chuyện', async () => {
    const [a, b, outsider] = await signUpMany(3);
    const id = await openChat(a, b);
    expect((await as(app, a).patch(`/api/messages/conversations/${id}/nickname`).send({ userId: outsider.id, nickname: 'x' })).status).toBe(400);
  });

  it('thả cảm xúc / thu hồi được báo bằng "message:update" chứ không phải "message:new" (không bị tính là tin mới)', async () => {
    const [a, b] = await signUpMany(2);
    const id = await openChat(a, b);
    const base = `/api/messages/conversations/${id}`;
    const message = (await as(app, a).post(`${base}/messages`).send({ content: 'chào' })).body.message;
    const events = await listen(b, ['message:new', 'message:update']);
    await as(app, b).post(`${base}/messages/${message.id}/react`).send({ emoji: '👍' });
    await as(app, a).delete(`${base}/messages/${message.id}`);
    await settle();
    expect(events['message:new']).toEqual([]);
    expect(events['message:update']).toMatchObject([{ conversationId: id, message: { id: message.id, reactions: { [b.id]: '👍' } } }, { message: { isRecalled: true } }]);
  });

  it('thu hồi tin chia sẻ bài viết thì bài được chia sẻ cũng biến mất', async () => {
    const [a, b] = await signUpMany(2);
    const id = await openChat(a, b);
    const post = await createPost(app, a);
    const { message } = (await as(app, a).post(`/api/messages/conversations/${id}/share-post`).send({ postId: post.id })).body;
    expect(message.sharedPostId).toBe(post.id);
    const recalled = (await as(app, a).delete(`/api/messages/conversations/${id}/messages/${message.id}`)).body.message;
    expect(recalled.sharedPostId).toBeUndefined();
  });

  it('không gửi được bài mình không có quyền xem vào chat', async () => {
    const [a, b, stranger] = await signUpMany(3);
    const id = await openChat(a, b);
    const post = await createPost(app, stranger, { privacy: 'only_me' });
    expect((await as(app, a).post(`/api/messages/conversations/${id}/share-post`).send({ postId: post.id })).status).toBe(404);
  });
});

describe('Đã đọc / chưa đọc trong chat', () => {
  const openChat = async (a: TestUser, b: TestUser) => (await as(app, a).post('/api/messages/conversations').send({ participantId: b.id })).body.conversation.id as string;
  const unreadOf = async (user: TestUser, id: string) => (await as(app, user).get('/api/messages/conversations')).body.conversations.find((c: { id: string }) => c.id === id)?.unreadCount;

  it('mở cuộc trò chuyện → người gửi được báo "đã xem" ngay; mở lại lần nữa thì không báo thừa', async () => {
    const [a, b] = await signUpMany(2);
    const id = await openChat(a, b);
    await as(app, a).post(`/api/messages/conversations/${id}/messages`).send({ content: 'chào' });
    const [eventsA, eventsB] = [await listen(a, ['message:read']), await listen(b, ['message:read'])];
    await as(app, b).get(`/api/messages/conversations/${id}/messages`);
    await as(app, b).get(`/api/messages/conversations/${id}/messages`);
    await settle();
    expect(eventsA['message:read']).toEqual([{ conversationId: id, userId: b.id }]);
    expect(eventsB['message:read']).toEqual([]);
  });

  it('POST /read (cửa sổ chat đang mở mà có tin mới) → hết "chưa đọc", người gửi được báo; người ngoài → 403', async () => {
    const [a, b, outsider] = await signUpMany(3);
    const id = await openChat(a, b);
    await as(app, a).post(`/api/messages/conversations/${id}/messages`).send({ content: 'chào' });
    expect(await unreadOf(b, id)).toBe(1);
    const events = await listen(a, ['message:read']);
    expect((await as(app, b).post(`/api/messages/conversations/${id}/read`)).body).toEqual({ ok: true });
    await settle();
    expect(await unreadOf(b, id)).toBe(0);
    expect(events['message:read']).toHaveLength(1);
    expect((await as(app, a).get(`/api/messages/conversations/${id}/messages`)).body.messages[0].isRead).toBe(true);
    expect((await as(app, outsider).post(`/api/messages/conversations/${id}/read`)).status).toBe(403);
  });

  it('tin hệ thống do mình gây ra (đổi màu, biệt danh, tạo nhóm) không bị tính là tin chưa đọc của mình', async () => {
    const [a, b, c] = await signUpMany(3);
    const id = await openChat(a, b);
    await as(app, a).patch(`/api/messages/conversations/${id}/theme`).send({ color: '#7c3aed' });
    await as(app, a).patch(`/api/messages/conversations/${id}/nickname`).send({ userId: b.id, nickname: 'Bi' });
    const events = await listen(b, ['message:new']);
    const group = (await as(app, a).post('/api/messages/conversations').send({ participantIds: [b.id, c.id], name: 'Nhóm' })).body.conversation.id;
    expect([await unreadOf(a, id), await unreadOf(a, group)]).toEqual([0, 0]);
    expect([await unreadOf(b, id), await unreadOf(b, group)]).toEqual([2, 1]);
    await settle();
    expect(events['message:new']).toMatchObject([{ conversationId: group, message: { kind: 'system' } }]); // người được thêm vào nhóm thấy nhóm ngay
  });
});

describe('Story: chỉ chủ story biết ai đã xem', () => {
  it('người xem chỉ thấy lượt xem và cảm xúc của chính mình', async () => {
    const [owner, a, b] = await signUpMany(3);
    const story = (await as(app, owner).post('/api/stories').send({ type: 'text', textContent: 'x' })).body.story;
    await as(app, a).post(`/api/stories/${story.id}/view`);
    await as(app, a).post(`/api/stories/${story.id}/react`).send({ emoji: '🔥' });
    const viewed = (await as(app, b).post(`/api/stories/${story.id}/view`)).body.story;
    const ids = (list: { userId: string }[]) => list.map((x) => x.userId);
    expect([ids(viewed.viewers), ids(viewed.reactions)]).toEqual([[b.id], []]);
    const listOf = async (user: TestUser) => (await as(app, user).get('/api/stories')).body.stories.find((s: { id: string }) => s.id === story.id);
    expect(ids((await listOf(a)).viewers)).toEqual([a.id]);
    expect(ids((await listOf(a)).reactions)).toEqual([a.id]);
    expect(ids((await listOf(owner)).viewers).sort()).toEqual([a.id, b.id].sort());
    expect(ids((await listOf(owner)).reactions)).toEqual([a.id]);
  });
});

describe('Story đã hết hạn', () => {
  it('không ghi nhận lượt xem, không thả cảm xúc được nữa', async () => {
    const [owner, viewer] = await signUpMany(2);
    const story = (await as(app, owner).post('/api/stories').send({ type: 'text', textContent: 'x' })).body.story;
    await StoryModel.updateOne({ _id: story.id }, { expiresAt: new Date(Date.now() - 1000) });
    expect((await as(app, viewer).post(`/api/stories/${story.id}/view`)).status).toBe(404);
    expect((await as(app, viewer).post(`/api/stories/${story.id}/react`).send({ emoji: '🔥' })).status).toBe(404);
  });
});

describe('Khởi động lại server', () => {
  it('mọi người được đưa về offline (server tắt đột ngột không kịp ghi)', async () => {
    const user = await signUp(app);
    await UserModel.updateOne({ _id: user.id }, { isOnline: true });
    await resetPresence();
    expect(await UserModel.countDocuments({ isOnline: true })).toBe(0);
    expect((await UserModel.findById(user.id)).lastActive).toBeInstanceOf(Date);
  });
});

describe('Bài viết', () => {
  it('chia sẻ bài có video thì bài chia sẻ cũng có video', async () => {
    const [a, b] = await signUpMany(2);
    const post = await createPost(app, a, { content: '', video: '/uploads/phim.mp4' });
    expect((await as(app, b).post(`/api/posts/${post.id}/share`).send({})).body.post.video).toBe('/uploads/phim.mp4');
  });

  it('chia sẻ bài của Trang thì trích tên Trang, không lộ quản trị viên đã đăng', async () => {
    const [owner, b] = await signUpMany(2);
    const page = (await as(app, owner).post('/api/pages').send({ name: 'Quán Cà Phê' })).body.page;
    const post = (await as(app, owner).post(`/api/pages/${page.id}/posts`).send({ content: 'Khai trương' })).body.post;
    const shared = (await as(app, b).post(`/api/posts/${post.id}/share`).send({})).body.post;
    expect(shared.content).toBe('[Chia sẻ từ @Quán Cà Phê]:\nKhai trương');
  });

  it('không sửa được bài thành bài trống', async () => {
    const a = await signUp(app);
    const post = await createPost(app, a, { content: 'có chữ', images: ['/uploads/a.png'] });
    expect((await as(app, a).patch(`/api/posts/${post.id}`).send({ content: '', images: [] })).status).toBe(400);
    expect((await as(app, a).patch(`/api/posts/${post.id}`).send({ content: '' })).status).toBe(200); // còn ảnh thì được
  });
});

describe('Bình luận', () => {
  const comment = async (user: TestUser, postId: string, data: object) => (await as(app, user).post('/api/comments').send({ postId, ...data })).body.comment;

  it('xoá bình luận gốc thì xoá luôn câu trả lời, số bình luận giảm đúng', async () => {
    const [a, b] = await signUpMany(2);
    const post = await createPost(app, a);
    const root = await comment(b, post.id, { content: 'gốc' });
    await comment(a, post.id, { content: 'trả lời 1', parentId: root.id });
    await comment(b, post.id, { content: 'trả lời 2', parentId: root.id });
    await comment(b, post.id, { content: 'bình luận khác' });
    const events = await listen(a, ['comment:delete']);
    const res = await as(app, b).delete(`/api/comments/${root.id}`);
    expect(res.body).toEqual({ ok: true, removedCount: 3 });
    expect((await PostModel.findById(post.id)).commentsCount).toBe(1);
    expect(await CommentModel.countDocuments({ post: post.id })).toBe(1);
    await settle();
    expect(events['comment:delete']).toEqual([{ postId: post.id, commentId: root.id, removedCount: 3 }]);
  });

  it('trả lời một câu trả lời → thành cấp 3, nằm dưới câu trả lời đó (bình luận có tối đa 3 cấp)', async () => {
    const a = await signUp(app);
    const post = await createPost(app, a);
    const root = await comment(a, post.id, { content: 'gốc' });
    const reply = await comment(a, post.id, { content: 'trả lời', parentId: root.id });
    expect((await comment(a, post.id, { content: 'trả lời của trả lời', parentId: reply.id })).parentId).toBe(reply.id);
  });

  it.each([
    ['Ngắn', undefined, 'đã bình luận về bài viết của bạn: "Ngắn"'],
    ['x'.repeat(40), undefined, `đã bình luận về bài viết của bạn: "${'x'.repeat(30)}..."`],
    ['', '/uploads/a.png', 'đã bình luận một ảnh về bài viết của bạn.'],
  ])('câu thông báo của bình luận %j', async (content, image, expected) => {
    const [a, b] = await signUpMany(2);
    const post = await createPost(app, a);
    await comment(b, post.id, { content, image });
    expect((await NotificationModel.findOne({ user: a.id, type: 'comment' })).content).toBe(expected);
  });
});

describe('Phân trang: người bị chặn được lọc trước khi cắt trang', () => {
  it('bài của nhóm, thành viên nhóm và bài của trang đều đủ số lượng mỗi trang', async () => {
    const [owner, blocked, me] = await signUpMany(3);
    const group = (await as(app, owner).post('/api/groups').send({ name: 'Nhóm' })).body.group;
    for (const user of [blocked, me]) await GroupMemberModel.create({ group: group.id, user: user.id });
    const page = (await as(app, owner).post('/api/pages').send({ name: 'Trang' })).body.page;
    await as(app, owner).post(`/api/pages/${page.id}/admins`).send({ userId: blocked.id });
    for (const user of [owner, blocked]) {
      await as(app, user).post(`/api/groups/${group.id}/posts`).send({ content: 'bài nhóm' });
      await as(app, user).post(`/api/pages/${page.id}/posts`).send({ content: 'bài trang' });
    }
    await block(me, blocked);
    // Người bị chặn đứng trước (bài mới hơn / vào nhóm sớm hơn) → nếu lọc sau khi cắt trang thì trang này sẽ thiếu
    expect((await as(app, me).get(`/api/groups/${group.id}/posts?limit=1`)).body.posts).toHaveLength(1);
    expect((await as(app, me).get(`/api/pages/${page.id}/posts?limit=1`)).body.posts).toHaveLength(1);
    expect((await as(app, me).get(`/api/groups/${group.id}/members?limit=2`)).body.members).toHaveLength(2);
  });
});

describe('Phân trang: hasMore cho biết còn trang sau hay không', () => {
  it('thành viên nhóm và người xin vào: đi hết các trang thì đủ người, không trùng, trang cuối có hasMore = false', async () => {
    const people = await signUpMany(5);
    const [owner, ...others] = people;
    const group = (await as(app, owner).post('/api/groups').send({ name: 'Nhóm' })).body.group;
    // Cùng một thời điểm tham gia (như dữ liệu tạo hàng loạt) thì thứ tự giữa các trang vẫn phải cố định
    const createdAt = new Date();
    await GroupMemberModel.insertMany(others.map((user) => ({ group: group.id, user: user.id, createdAt })));
    const page = async (skip: number) => (await as(app, owner).get(`/api/groups/${group.id}/members?limit=2&skip=${skip}`)).body;
    const pages = [await page(0), await page(2), await page(4)];
    expect(pages.map((p) => p.hasMore)).toEqual([true, true, false]);
    const ids = pages.flatMap((p) => p.members.map((m: { user: { id: string } }) => m.user.id));
    expect(new Set(ids)).toEqual(new Set(people.map((p) => p.id)));
    expect(ids).toHaveLength(5);
    expect((await page(3)).hasMore).toBe(false); // vừa đủ: 3 + 2 = 5

    await GroupMemberModel.updateMany({ group: group.id, role: 'member' }, { status: 'pending' });
    const pending = async (query: string) => (await as(app, owner).get(`/api/groups/${group.id}/members?status=pending&${query}`)).body;
    expect(await pending('limit=3')).toMatchObject({ hasMore: true });
    expect((await pending('limit=3&skip=3')).members).toHaveLength(1);
    expect((await pending('limit=4')).hasMore).toBe(false);
  });

  it('người theo dõi Trang', async () => {
    const [owner, ...fans] = await signUpMany(4);
    const page = (await as(app, owner).post('/api/pages').send({ name: 'Trang' })).body.page;
    for (const fan of fans) await as(app, fan).post(`/api/pages/${page.id}/follow`);
    const followers = async (query: string) => (await as(app, owner).get(`/api/pages/${page.id}/followers?${query}`)).body;
    const first = await followers('limit=2');
    const second = await followers('limit=2&skip=2');
    expect([first.hasMore, second.hasMore]).toEqual([true, false]);
    expect(new Set([...first.users, ...second.users].map((u: { id: string }) => u.id))).toEqual(new Set(fans.map((f) => f.id)));
  });
});

describe('Bài trong nhóm và bài của Trang giữ đủ thông tin người đăng đã chọn', () => {
  it.each(['groups', 'pages'])('/api/%s/:id/posts lưu nhãn chủ đề, cảm xúc và vị trí', async (kind) => {
    const owner = await signUp(app);
    const created = (await as(app, owner).post(`/api/${kind}`).send({ name: 'Nơi đăng' })).body;
    const id = (created.group ?? created.page).id;
    const send = (body: object) => as(app, owner).post(`/api/${kind}/${id}/posts`).send(body);
    const { post } = (await send({ content: 'Nội dung bất kỳ', topics: ['du-lich', 'am-nhac'], feeling: 'hạnh phúc', location: 'Huế' })).body;
    expect(post).toMatchObject({ topics: ['du-lich', 'am-nhac'], feeling: 'hạnh phúc', location: 'Huế' });
    expect((await send({ content: 'x', topics: ['nhan-khong-co-that'] })).status).toBe(400);
    expect((await send({ content: 'x', topics: ['du-lich', 'am-nhac', 'lam-dep', 'thu-cung'] })).status).toBe(400); // tối đa 3 nhãn
  });
});

describe('Sửa bài: gỡ video / cảm xúc / vị trí', () => {
  it('gửi chuỗi rỗng → gỡ khỏi bài; bỏ trống hẳn → giữ nguyên; gỡ hết thành bài trống → từ chối', async () => {
    const me = await signUp(app);
    const post = await createPost(app, me, { content: 'chuyến đi', video: '/uploads/a.mp4', feeling: 'vui', location: 'Huế' });
    const edit = (body: object) => as(app, me).patch(`/api/posts/${post.id}`).send(body);
    expect((await edit({ content: 'chuyến đi 2' })).body.post).toMatchObject({ video: '/uploads/a.mp4', feeling: 'vui', location: 'Huế' });
    const edited = (await edit({ video: '', feeling: '', location: '' })).body.post;
    expect([edited.video, edited.feeling, edited.location].some(Boolean)).toBe(false);
    expect((await edit({ content: '', video: '' })).status).toBe(400);
  });

  it('bài nhóm không có video: gửi video = "" không bị tính là đổi nội dung nên không phải duyệt lại; gỡ video thật thì phải duyệt lại', async () => {
    const [owner, member] = await signUpMany(2);
    const group = (await as(app, owner).post('/api/groups').send({ name: 'Nhóm', postApproval: true })).body.group;
    await GroupMemberModel.create({ group: group.id, user: member.id });
    const approvedPost = async (body: object) => {
      const { post } = (await as(app, member).post(`/api/groups/${group.id}/posts`).send(body)).body;
      await as(app, owner).post(`/api/groups/${group.id}/posts/${post.id}/approve`);
      return post.id as string;
    };
    const editStatus = async (id: string, body: object) => (await as(app, member).patch(`/api/posts/${id}`).send(body)).body.post.groupStatus;
    expect(await editStatus(await approvedPost({ content: 'chữ' }), { content: 'chữ', images: [], video: '', feeling: 'vui' })).toBe('approved');
    expect(await editStatus(await approvedPost({ content: 'chữ', video: '/uploads/b.mp4' }), { content: 'chữ', video: '' })).toBe('pending');
  });
});

describe('Sự kiện của nhóm', () => {
  it('hơn 200 sự kiện đã qua vẫn thấy sự kiện sắp diễn ra', async () => {
    const owner = await signUp(app);
    const group = (await as(app, owner).post('/api/groups').send({ name: 'Nhóm' })).body.group;
    const HOUR = 3_600_000;
    const make = (title: string, startsAt: number, endsAt?: number) => ({ group: group.id, creator: owner.id, title, startsAt: new Date(startsAt), endsAt: endsAt && new Date(endsAt) });
    await GroupEventModel.insertMany([
      ...Array.from({ length: 201 }, (_, i) => make(`cũ ${i}`, Date.now() - (i + 10) * HOUR)),
      make('đang diễn ra (không ghi giờ kết thúc)', Date.now() - HOUR),
      make('dài ngày', Date.now() - 50 * HOUR, Date.now() + HOUR),
      make('sắp tới', Date.now() + HOUR),
    ]);
    const titles = async (scope: string) => (await as(app, owner).get(`/api/groups/${group.id}/events${scope}`)).body.events.map((e: { title: string }) => e.title);
    expect(await titles('')).toEqual(['dài ngày', 'đang diễn ra (không ghi giờ kết thúc)', 'sắp tới']);
    expect((await titles('?scope=past')).slice(0, 2)).toEqual(['cũ 0', 'cũ 1']);
  });
});

describe('Không để sót / trùng dữ liệu', () => {
  it('xoá trang thì xoá luôn đánh giá của trang', async () => {
    const [owner, b] = await signUpMany(2);
    const page = (await as(app, owner).post('/api/pages').send({ name: 'Trang' })).body.page;
    await as(app, b).post(`/api/pages/${page.id}/reviews`).send({ rating: 5 });
    await as(app, owner).delete(`/api/pages/${page.id}`);
    expect(await PageReviewModel.countDocuments({ page: page.id })).toBe(0);
  });

  it('hai người mời nhau cùng lúc, cả hai cùng chấp nhận → chỉ một quan hệ bạn bè, không còn lời mời', async () => {
    const [a, b] = await signUpMany(2);
    const [ab, ba] = await FriendRequestModel.create([{ sender: a.id, receiver: b.id }, { sender: b.id, receiver: a.id }]);
    await as(app, b).post(`/api/friends/requests/${ab.id}/accept`);
    await as(app, a).post(`/api/friends/requests/${ba.id}/accept`);
    expect(await FriendshipModel.countDocuments({ $or: [{ userA: a.id }, { userB: a.id }] })).toBe(1);
    expect(await FriendRequestModel.countDocuments({ $or: [{ sender: a.id }, { receiver: a.id }] })).toBe(0);
  });

  it('thành viên nhóm không bị ảnh hưởng bởi người đã xoá tài khoản khi đếm trang', async () => {
    const owner = await signUp(app);
    const group = (await as(app, owner).post('/api/groups').send({ name: 'Nhóm' })).body.group;
    await GroupMemberModel.create({ group: group.id, user: bogusId });
    expect((await as(app, owner).get(`/api/groups/${group.id}/members`)).body.members).toHaveLength(1);
  });
});
