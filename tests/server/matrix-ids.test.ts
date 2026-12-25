import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { UserModel } from '../../server/models/User';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, befriend, createPost, bogusId, TestUser } from './helpers';
import { PROTECTED_ROUTES, ADMIN_ROUTES, paramsOf, fillPath, Route } from './routeTable';

// MA TRẬN ID: MỌI route có tham số × TỪNG vị trí tham số × (id sai định dạng | id đúng định dạng nhưng không tồn tại).
// Các tham số CÒN LẠI luôn là dữ liệu THẬT mà người gọi có quyền (nhóm mình làm chủ, hội thoại mình tham gia...),
// và body luôn hợp lệ — để request đi tới đúng đoạn code xử lý tham số đang thử, không bị chặn sớm ở bước khác.
// Luật: id sai định dạng → 400/404; id không tồn tại → 404; KHÔNG BAO GIỜ 500, luôn có câu báo lỗi.

let app: Express;
let me: TestUser;
let other: TestUser;
let admin: TestUser;
/** Id thật của từng loại dữ liệu, điền vào tham số không phải đang thử. */
const real: Record<string, string> = {};

beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
  me = await signUp(app, 'IdMe');
  other = await signUp(app, 'IdOther');
  admin = await signUp(app, 'IdAdmin');
  const stranger = await signUp(app, 'IdStranger');
  await UserModel.updateOne({ _id: admin.id }, { role: 'admin' });
  await befriend(app, me, other);
  const api = as(app, me);

  // Bài viết (có thăm dò để bình chọn được), bình luận, thông báo (other thả cảm xúc bài của me)
  real.post = (await createPost(app, me, { content: 'bài thử', poll: { options: ['A', 'B'] } })).id;
  real.comment = (await api.post('/api/comments').send({ postId: real.post, content: 'bình luận' })).body.comment.id;
  await as(app, other).post(`/api/posts/${real.post}/react`).send({ type: 'like' });
  real.notification = (await api.get('/api/notifications')).body.notifications[0].id;
  real.friendRequest = (await as(app, stranger).post('/api/friends/requests').send({ targetUserId: me.id })).body.request.id;

  // Hội thoại + tin nhắn, story, reel
  real.conversation = (await api.post('/api/messages/conversations').send({ participantId: other.id })).body.conversation.id;
  real.message = (await api.post(`/api/messages/conversations/${real.conversation}/messages`).send({ content: 'chào' })).body.message.id;
  real.groupChat = (await api.post('/api/messages/conversations').send({ participantIds: [other.id, stranger.id], name: 'Nhóm chat' })).body.conversation.id;
  real.story = (await api.post('/api/stories').send({ type: 'text', textContent: 'story' })).body.story.id;
  real.reel = (await api.post('/api/reels').send({ video: '/uploads/v.mp4' })).body.reel.id;

  // Trang: other là quản trị viên; một bài của trang
  real.page = (await api.post('/api/pages').send({ name: 'Trang thử' })).body.page.id;
  await api.post(`/api/pages/${real.page}/admins`).send({ userId: other.id });
  real.pagePost = (await api.post(`/api/pages/${real.page}/posts`).send({ content: 'bài của trang' })).body.post.id;

  // Nhóm: other là thành viên; một bài của other, một sự kiện, một báo cáo
  real.group = (await api.post('/api/groups').send({ name: 'Nhóm thử' })).body.group.id;
  await as(app, other).post(`/api/groups/${real.group}/join`).send({});
  await api.post(`/api/groups/${real.group}/members/${other.id}/approve`);
  real.groupPost = (await as(app, other).post(`/api/groups/${real.group}/posts`).send({ content: 'bài trong nhóm' })).body.post.id;
  const startsAt = new Date(Date.now() + 7 * 86400000).toISOString();
  real.event = (await api.post(`/api/groups/${real.group}/events`).send({ title: 'Sự kiện', startsAt })).body.event.id;
  await api.post(`/api/groups/${real.group}/posts/${real.groupPost}/report`).send({ reason: 'thử' });
  real.groupReport = (await api.get(`/api/groups/${real.group}/reports`)).body.reports[0].id;

  // Báo cáo vi phạm gửi quản trị hệ thống + thông báo hệ thống
  await as(app, other).post('/api/reports').send({ targetType: 'post', targetId: real.post, reason: 'spam' });
  real.adminReport = (await as(app, admin).get('/api/admin/reports')).body.reports[0].id;
  real.announcement = (await as(app, admin).post('/api/admin/announcements').send({ title: 'Tin', message: 'Nội dung' })).body.announcement.id;
});
afterAll(disconnectTestDb);

/** Id thật cho tham số `name` của route `path` (cùng tên ":id" nhưng mỗi nhóm route là một loại dữ liệu khác). */
function realValueFor(path: string, name: string): string {
  if (name === 'userId') return other.id;
  if (path.startsWith('/api/messages/conversations/:id/members')) return real.groupChat; // thêm / xoá thành viên chỉ có ở nhóm chat
  if (name === 'messageId') return real.message;
  if (name === 'eventId') return real.event;
  if (name === 'reportId') return real.groupReport;
  if (name === 'postId') return path.startsWith('/api/pages') ? real.pagePost : real.groupPost;
  // name === 'id': tuỳ nhóm route
  const byPrefix: [string, string][] = [
    ['/api/admin/users', other.id], ['/api/admin/posts', real.post], ['/api/admin/comments', real.comment], ['/api/admin/groups', real.group],
    ['/api/admin/pages', real.page], ['/api/admin/reports', real.adminReport], ['/api/admin/announcements', real.announcement],
    ['/api/users', other.id], ['/api/posts', real.post], ['/api/comments', real.comment], ['/api/friends/requests', real.friendRequest],
    ['/api/messages', real.conversation], ['/api/notifications', real.notification], ['/api/stories', real.story], ['/api/reels', real.reel],
    ['/api/pages', real.page], ['/api/groups', real.group],
  ];
  return byPrefix.find(([prefix]) => path.startsWith(prefix))![1];
}

/** Body HỢP LỆ cho từng route (để kiểm tra dữ liệu không chặn trước khi tới phần xử lý id). */
function validBody(path: string): Record<string, unknown> {
  const future = new Date(Date.now() + 7 * 86400000).toISOString();
  const bodies: [RegExp, Record<string, unknown>][] = [
    [/\/posts\/:id$/, { content: 'sửa' }],
    [/\/vote$/, { options: [0] }],
    [/\/react$/, { type: 'like', emoji: '❤️' }],
    [/\/pin-comment$/, { commentId: real.comment }],
    [/\/api\/comments\/:id$/, { content: 'sửa' }],
    [/\/nickname$/, { userId: other.id, nickname: 'biệt danh' }],
    [/\/conversations\/:id\/messages\/:messageId$/, { content: 'sửa' }],
    [/\/mute$/, { muted: true }],
    [/\/api\/groups\/:id\/invites$/, { userIds: [other.id] }],
    [/\/conversations\/:id\/members$/, { userIds: [admin.id] }],
    [/\/theme$/, { color: '#2563eb' }],
    [/\/conversations\/:id\/messages$/, { content: 'x' }],
    [/\/share-post$/, { postId: real.post }],
    [/\/api\/pages\/:id$/, { description: 'mô tả' }],
    [/\/api\/pages\/:id\/admins$/, { userId: other.id }],
    [/\/api\/(pages|groups)\/:id\/posts$/, { content: 'bài mới' }],
    [/\/reviews$/, { rating: 5 }],
    [/\/api\/groups\/:id$/, { description: 'mô tả' }],
    [/\/members\/:userId$/, { role: 'member' }],
    [/\/transfer$/, { userId: other.id }],
    [/\/report$/, { reason: 'spam' }],
    [/\/resolve$/, { action: 'dismiss' }],
    [/\/events$/, { title: 'Sự kiện mới', startsAt: future }],
    [/\/rsvp$/, { status: 'going' }],
    [/\/ban$/, { banned: false }],
    [/\/role$/, { role: 'user' }],
    [/\/admin\/reports\/:id$/, { status: 'dismissed' }],
  ];
  return bodies.find(([pattern]) => pattern.test(path))?.[1] ?? {};
}

/** Gửi request: tham số `target` = `value`, các tham số khác = id thật. Route quản trị gọi bằng tài khoản quản trị. */
function send([method, path]: Route, target: string, value: string) {
  const values: Record<string, string> = {};
  for (const name of paramsOf(path)) values[name] = name === target ? value : realValueFor(path, name);
  const user = ADMIN_ROUTES.some(([m, p]) => m === method && p === path) ? admin : me;
  const req = as(app, user)[method](fillPath(path, values));
  return method === 'get' || method === 'delete' ? req : req.send(validBody(path));
}

/** Mọi cặp (route, tham số) cần thử. */
const cases: [Route, string][] = PROTECTED_ROUTES.flatMap((route) => paramsOf(route[1]).map((name) => [route, name] as [Route, string]));

describe(`Id SAI ĐỊNH DẠNG ở từng tham số (${cases.length} vị trí × 13 giá trị)`, () => {
  const badIds = [
    'xyz', '123', 'abc-def', '%20', '%25', 'null', 'undefined', '0', '-1',
    'aaaaaaaaaaaa', // 12 ký tự: Mongoose coi là ObjectId hợp lệ (12 byte) → phải ra 404, không lỗi
    '12345678901234567890123', // 23 ký tự hex
    '1234567890123456789012345', // 25 ký tự hex
    'zzzzzzzzzzzzzzzzzzzzzzzz', // 24 ký tự nhưng không phải hex
  ];
  for (const [route, name] of cases) {
    for (const bad of badIds) {
      it(`${route[0].toUpperCase()} ${route[1]} | :${name} = ${JSON.stringify(bad)} → 400/404`, async () => {
        const res = await send(route, name, bad);
        expect([400, 404]).toContain(res.status);
        expect(typeof res.body.error).toBe('string');
      });
    }
  }
});

// Thao tác "gỡ bỏ" mang tính luỹ đẳng: đối tượng không tồn tại thì coi như đã xong → 200 (bấm lại lần 2 không báo lỗi).
const IDEMPOTENT = new Set(['DELETE /api/friends/:userId', 'DELETE /api/users/:id/block', 'DELETE /api/users/:id/follow']);

describe(`Id ĐÚNG ĐỊNH DẠNG nhưng KHÔNG TỒN TẠI ở từng tham số (${cases.length})`, () => {
  for (const [route, name] of cases) {
    const key = `${route[0].toUpperCase()} ${route[1]}`;
    const expected = IDEMPOTENT.has(key) ? 200 : 404;
    it(`${key} | :${name} không tồn tại → ${expected}`, async () => {
      const res = await send(route, name, bogusId);
      expect(res.status).toBe(expected);
      if (expected === 404) expect(typeof res.body.error).toBe('string');
    });
  }
});
