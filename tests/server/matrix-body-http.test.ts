import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import type { Express } from 'express';
import { UserModel } from '../../server/models/User';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, befriend, createPost, bogusId, TestUser } from './helpers';
import { fillPath } from './routeTable';

// MA TRẬN DỮ LIỆU GỬI LÊN QUA HTTP THẬT: mọi route nhận body × (body hợp lệ | mỗi trường bị làm sai).
// Chứng minh mỗi route đã GẮN ĐÚNG bộ kiểm tra dữ liệu (validate(schema)) ở thư mục server/validation/:
//   - body hợp lệ thì KHÔNG bị chặn bởi bộ kiểm tra (có thể vẫn bị từ chối vì lý do nghiệp vụ, nhưng câu lỗi khác);
//   - mỗi trường sai → 400 "Dữ liệu không hợp lệ." và `details` chỉ ra ĐÚNG trường bị sai.
// Người gọi luôn có đủ quyền (chủ nhóm, chủ trang, quản trị viên hệ thống...) để request đi tới bước kiểm tra dữ liệu.

const INVALID = 'Dữ liệu không hợp lệ.';
const FUTURE = new Date(Date.now() + 30 * 86400000).toISOString();

let app: Express;
let me: TestUser;
let other: TestUser;
let admin: TestUser;
const ids: Record<string, string> = {};

beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
  me = await signUp(app, 'BodyMe');
  other = await signUp(app, 'BodyOther');
  admin = await signUp(app, 'BodyAdmin');
  await UserModel.updateOne({ _id: admin.id }, { role: 'admin' });
  await befriend(app, me, other);
  const api = as(app, me);
  ids.post = (await createPost(app, me, { content: 'bài', poll: { options: ['A', 'B'] } })).id;
  ids.comment = (await api.post('/api/comments').send({ postId: ids.post, content: 'bình luận' })).body.comment.id;
  ids.conversation = (await api.post('/api/messages/conversations').send({ participantId: other.id })).body.conversation.id;
  ids.message = (await api.post(`/api/messages/conversations/${ids.conversation}/messages`).send({ content: 'chào' })).body.message.id;
  ids.story = (await as(app, other).post('/api/stories').send({ type: 'text', textContent: 'story' })).body.story.id;
  ids.page = (await api.post('/api/pages').send({ name: 'Trang' })).body.page.id;
  ids.group = (await api.post('/api/groups').send({ name: 'Nhóm' })).body.group.id;
  await as(app, other).post(`/api/groups/${ids.group}/join`).send({});
  await api.post(`/api/groups/${ids.group}/members/${other.id}/approve`);
  ids.groupPost = (await as(app, other).post(`/api/groups/${ids.group}/posts`).send({ content: 'bài nhóm' })).body.post.id;
  ids.event = (await api.post(`/api/groups/${ids.group}/events`).send({ title: 'Sự kiện', startsAt: FUTURE })).body.event.id;
  await api.post(`/api/groups/${ids.group}/posts/${ids.groupPost}/report`).send({ reason: 'spam' });
  ids.groupReport = (await api.get(`/api/groups/${ids.group}/reports`)).body.reports[0].id;
  await as(app, other).post('/api/reports').send({ targetType: 'post', targetId: ids.post, reason: 'spam' });
  ids.adminReport = (await as(app, admin).get('/api/admin/reports')).body.reports[0].id;
});
afterAll(disconnectTestDb);

interface BodyRoute {
  method: 'post' | 'patch';
  /** Đường dẫn mẫu: ':post', ':group'... được thay bằng id thật tạo ở beforeAll (':other' = người dùng thứ hai). */
  path: string;
  /** Người gọi: me (mặc định), admin (quản trị hệ thống) hoặc anon (chưa đăng nhập — route công khai). */
  caller?: 'me' | 'admin' | 'anon';
  valid: () => Record<string, unknown>;
  /** [trường bị sai, giá trị sai] — details phải chỉ ra đúng trường này. */
  invalid: [field: string, value: unknown][];
}

const ROUTES: BodyRoute[] = [
  // ----- Tài khoản (công khai) -----
  { method: 'post', path: '/api/auth/register', caller: 'anon', valid: () => ({ name: 'Mới', username: `new_${Date.now()}`, email: `new${Date.now()}@test.vn`, password: '123456' }), invalid: [['name', ''], ['username', 'có dấu'], ['email', 'sai'], ['password', '123'], ['interests', ['khong-co']], ['purposes', ['khong-co']]] },
  { method: 'post', path: '/api/auth/login', caller: 'anon', valid: () => ({ email: 'a@b.vn', password: 'x' }), invalid: [['email', 'sai'], ['password', ''], ['password', 'x'.repeat(201)]] },
  { method: 'post', path: '/api/auth/forgot-password', caller: 'anon', valid: () => ({ email: 'khongco@test.vn' }), invalid: [['email', ''], ['email', 'abc']] },
  { method: 'post', path: '/api/auth/reset-password', caller: 'anon', valid: () => ({ email: 'a@b.vn', token: 'sai', password: '123456' }), invalid: [['email', 'x'], ['token', ''], ['password', '1']] },
  { method: 'post', path: '/api/auth/verify-email', caller: 'anon', valid: () => ({ email: 'a@b.vn', token: 'sai' }), invalid: [['email', 'x'], ['token', '']] },
  // ----- Hồ sơ -----
  { method: 'patch', path: '/api/users/me', valid: () => ({ bio: 'xin chào' }), invalid: [['name', ''], ['bio', 'b'.repeat(501)], ['avatar', 'javascript:alert(1)'], ['avatarFrame', 'tim'], ['birthDate', '2001-02-29'], ['relationship', 'secret'], ['website', 'w'.repeat(301)]] },
  { method: 'patch', path: '/api/users/me/password', valid: () => ({ currentPassword: 'sai-mat-khau', newPassword: '1234567' }), invalid: [['currentPassword', ''], ['newPassword', '123']] },
  // ----- Bài viết -----
  { method: 'post', path: '/api/posts', valid: () => ({ content: 'bài mới' }), invalid: [['content', 'c'.repeat(10001)], ['privacy', 'secret'], ['images', ['javascript:x']], ['video', 'data:video/mp4,AAAA'], ['taggedUserIds', ['123']], ['wallOwnerId', 'x'], ['topics', ['khong-co']], ['poll', { options: ['A'] }]] },
  { method: 'patch', path: '/api/posts/:post', valid: () => ({ content: 'sửa' }), invalid: [['content', 5], ['privacy', 'PUBLIC'], ['feeling', 'f'.repeat(101)], ['location', 'l'.repeat(201)]] },
  { method: 'post', path: '/api/posts/:post/vote', valid: () => ({ options: [0] }), invalid: [['options', [6]], ['options', 'A'], ['options', [0, 1, 2, 3, 4, 5, 0]]] },
  { method: 'post', path: '/api/posts/:post/react', valid: () => ({ type: 'like' }), invalid: [['type', 'dislike'], ['type', '']] },
  { method: 'post', path: '/api/posts/:post/pin-comment', valid: () => ({ commentId: ids.comment }), invalid: [['commentId', 'x'], ['commentId', 123]] },
  { method: 'post', path: '/api/posts/:post/share', valid: () => ({ message: 'xem nè' }), invalid: [['message', 'm'.repeat(2001)], ['message', 1]] },
  // ----- Bình luận -----
  { method: 'post', path: '/api/comments', valid: () => ({ postId: ids.post, content: 'hay' }), invalid: [['postId', 'x'], ['content', 'c'.repeat(3001)], ['image', 'javascript:x'], ['parentId', '1'], ['taggedUserIds', Array(51).fill(bogusId)]] },
  { method: 'patch', path: '/api/comments/:comment', valid: () => ({ content: 'sửa' }), invalid: [['content', 'c'.repeat(3001)], ['content', null]] },
  { method: 'post', path: '/api/comments/:comment/react', valid: () => ({ type: 'wow' }), invalid: [['type', 'meh'], ['type', null]] },
  // ----- Bạn bè, tin nhắn -----
  { method: 'post', path: '/api/friends/requests', valid: () => ({ targetUserId: bogusId }), invalid: [['targetUserId', ''], ['targetUserId', 'abc']] },
  { method: 'post', path: '/api/messages/conversations', valid: () => ({ participantId: other.id }), invalid: [['participantId', 'x'], ['participantIds', ['x']], ['name', 'n'.repeat(151)]] },
  { method: 'patch', path: '/api/messages/conversations/:conversation/nickname', valid: () => ({ userId: other.id, nickname: 'Bạn thân' }), invalid: [['userId', 'x'], ['nickname', 'n'.repeat(61)]] },
  { method: 'patch', path: '/api/messages/conversations/:conversation/theme', valid: () => ({ color: '#7c3aed' }), invalid: [['color', 'red'], ['color', '#7C3AED']] },
  { method: 'post', path: '/api/messages/conversations/:conversation/messages', valid: () => ({ content: 'x' }), invalid: [['content', 'm'.repeat(5001)], ['attachments', Array(11).fill({ type: 'file', url: '/u/a', name: 'a' })], ['attachments', [{ type: 'video', url: '/u/a', name: 'a' }]]] },
  { method: 'post', path: '/api/messages/conversations/:conversation/share-post', valid: () => ({ postId: ids.post }), invalid: [['postId', 'x'], ['message', 'm'.repeat(2001)]] },
  { method: 'post', path: '/api/messages/conversations/:conversation/messages/:message/react', valid: () => ({ emoji: '👍' }), invalid: [['emoji', ''], ['emoji', 'e'.repeat(9)]] },
  // ----- Story, reels -----
  { method: 'post', path: '/api/stories', valid: () => ({ type: 'text', textContent: 'hi' }), invalid: [['type', 'video'], ['privacy', 'only_me'], ['textContent', 't'.repeat(501)], ['mediaUrl', 'javascript:x']] },
  { method: 'post', path: '/api/stories/:story/react', valid: () => ({ emoji: '🔥' }), invalid: [['emoji', '👍'], ['emoji', '']] },
  { method: 'post', path: '/api/reels', valid: () => ({ video: '/uploads/v.mp4' }), invalid: [['video', ''], ['video', 'javascript:x'], ['caption', 'c'.repeat(301)], ['privacy', 'only_me']] },
  // ----- Trang -----
  { method: 'post', path: '/api/pages', valid: () => ({ name: 'Trang mới' }), invalid: [['name', 'a'], ['category', 'shop'], ['website', 'shop.vn'], ['phone', 'abc'], ['email', 'x@'], ['cta', { label: 'buy', url: 'https://x.vn' }]] },
  { method: 'patch', path: '/api/pages/:page', valid: () => ({ description: 'mô tả' }), invalid: [['name', 'a'], ['description', 'd'.repeat(1001)], ['avatar', 'javascript:x']] },
  { method: 'post', path: '/api/pages/:page/admins', valid: () => ({ userId: bogusId }), invalid: [['userId', 'x']] },
  { method: 'post', path: '/api/pages/:page/posts', valid: () => ({ content: 'bài của trang' }), invalid: [['content', 'c'.repeat(10001)], ['images', Array(21).fill('/u/a.png')]] },
  { method: 'post', path: '/api/pages/:page/reviews', caller: 'admin', valid: () => ({ rating: 5 }), invalid: [['rating', 0], ['rating', 6], ['rating', 4.5], ['rating', '5'], ['text', 't'.repeat(1001)]] },
  // ----- Nhóm -----
  { method: 'post', path: '/api/groups', valid: () => ({ name: 'Nhóm mới' }), invalid: [['name', 'a'], ['privacy', 'secret'], ['rules', Array(11).fill('r')], ['joinQuestions', ['1', '2', '3', '4']], ['postApproval', 'yes']] },
  { method: 'patch', path: '/api/groups/:group', valid: () => ({ description: 'mô tả' }), invalid: [['name', 'a'], ['privacy', 'hidden'], ['rules', ['']]] },
  { method: 'post', path: '/api/groups/:group/join', valid: () => ({}), invalid: [['answers', ['1', '2', '3', '4']], ['answers', 'có']] },
  { method: 'patch', path: '/api/groups/:group/members/:other', valid: () => ({ role: 'member' }), invalid: [['role', 'owner'], ['role', '']] },
  { method: 'post', path: '/api/groups/:group/transfer', valid: () => ({ userId: bogusId }), invalid: [['userId', 'x']] },
  { method: 'post', path: '/api/groups/:group/posts', valid: () => ({ content: 'bài' }), invalid: [['content', 'c'.repeat(10001)], ['announcement', 'yes'], ['video', 'javascript:x']] },
  { method: 'post', path: '/api/groups/:group/posts/:groupPost/report', valid: () => ({ reason: 'spam' }), invalid: [['reason', 'r'.repeat(301)], ['reason', 5]] },
  { method: 'post', path: '/api/groups/:group/reports/:groupReport/resolve', valid: () => ({ action: 'dismiss' }), invalid: [['action', 'delete'], ['action', '']] },
  { method: 'post', path: '/api/groups/:group/events', valid: () => ({ title: 'Sự kiện mới', startsAt: FUTURE }), invalid: [['title', 'a'], ['startsAt', 'ngày mai'], ['endsAt', '2099-01-01'], ['location', 'l'.repeat(201)]] },
  { method: 'post', path: '/api/groups/:group/events/:event/rsvp', valid: () => ({ status: 'going' }), invalid: [['status', 'maybe'], ['status', '']] },
  // ----- Báo cáo, tín hiệu, quản trị -----
  { method: 'post', path: '/api/reports', valid: () => ({ targetType: 'comment', targetId: ids.comment, reason: 'spam' }), invalid: [['targetType', 'story'], ['targetId', 'x'], ['reason', 'boring'], ['description', 'd'.repeat(1001)]] },
  { method: 'post', path: '/api/signals', valid: () => ({ events: [{ postId: ids.post, type: 'view' }] }), invalid: [['events', []], ['events', Array(51).fill({ postId: ids.post, type: 'view' })], ['events', [{ postId: 'x', type: 'view' }]]] },
  { method: 'patch', path: '/api/admin/users/:other/ban', caller: 'admin', valid: () => ({ banned: false }), invalid: [['banned', 'false'], ['reason', 'r'.repeat(501)]] },
  { method: 'patch', path: '/api/admin/users/:other/role', caller: 'admin', valid: () => ({ role: 'user' }), invalid: [['role', 'moderator'], ['role', 'ADMIN']] },
  { method: 'patch', path: '/api/admin/reports/:adminReport', caller: 'admin', valid: () => ({ status: 'dismissed' }), invalid: [['status', 'pending'], ['note', 'n'.repeat(501)], ['removeContent', 'yes']] },
  { method: 'post', path: '/api/admin/announcements', caller: 'admin', valid: () => ({ title: 'Tin', message: 'Nội dung' }), invalid: [['title', ''], ['message', ''], ['type', 'danger'], ['title', 't'.repeat(101)]] },
];

/** Gửi body tới route với đúng người gọi. */
function send(route: BodyRoute, body: Record<string, unknown>) {
  const url = fillPath(route.path, { ...ids, other: other.id });
  if (route.caller === 'anon') return request(app)[route.method](url).send(body);
  const user = route.caller === 'admin' ? admin : me;
  return as(app, user)[route.method](url).send(body);
}

for (const route of ROUTES) {
  describe(`${route.method.toUpperCase()} ${route.path}`, () => {
    it('body hợp lệ → không bị bộ kiểm tra dữ liệu chặn', async () => {
      const res = await send(route, route.valid());
      expect(res.body.error).not.toBe(INVALID);
      expect(res.status).toBeLessThan(500);
    });
    for (const [field, value] of route.invalid) {
      const shown = JSON.stringify(value);
      it(`${field} = ${shown.length > 40 ? `${shown.slice(0, 37)}…` : shown} → 400, chỉ ra trường "${field}"`, async () => {
        const res = await send(route, { ...route.valid(), [field]: value });
        expect(res.status).toBe(400);
        expect(res.body.error).toBe(INVALID);
        const paths = (res.body.details as { path: string }[]).map((d) => d.path);
        expect(paths.some((p) => p === field || p.startsWith(`${field}.`))).toBe(true);
      });
    }
  });
}
