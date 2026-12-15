import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';
import { io as connect, Socket } from 'socket.io-client';
import type { Express } from 'express';
import { setupSocketServer } from '../../server/socketServer';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, TestUser } from './helpers';
import { PostModel } from '../../server/models/Post';

// Nhóm & fanpage đa dạng: thăm dò ý kiến, ghim bài, bài thông báo, chủ đề + gợi ý theo sở thích, đánh giá trang, liên hệ / nút CTA,
// xu hướng, và realtime (cập nhật nhóm / trang, đồng bộ đã đọc, cảm xúc bình luận).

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

const api = (u: Pick<TestUser, 'token'>) => as(app, u);
const settle = (ms = 250) => new Promise((r) => setTimeout(r, ms));
async function listen(user: TestUser, events: string[]) {
  const socket = connect(url, { auth: { token: user.token }, transports: ['websocket'], forceNew: true });
  sockets.push(socket);
  const received: Record<string, unknown[]> = Object.fromEntries(events.map((e) => [e, []]));
  events.forEach((e) => socket.on(e, (p) => received[e].push(p)));
  await new Promise<void>((resolve, reject) => {
    socket.on('connect', () => resolve());
    socket.on('connect_error', reject);
  });
  await settle(60);
  return received;
}

describe('Realtime bổ sung', () => {
  it('đánh dấu thông báo đã đọc → các tab khác của chính mình nhận notifications:read; người khác không', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const c = await signUp(app);
    await api(b).post('/api/friends/requests').send({ targetUserId: a.id });
    await api(c).post('/api/friends/requests').send({ targetUserId: a.id });
    const mine = await listen(a, ['notifications:read']);
    const other = await listen(b, ['notifications:read']);
    const first = (await api(a).get('/api/notifications')).body.notifications[0].id;
    await api(a).patch(`/api/notifications/${first}/read`);
    await api(a).patch('/api/notifications/read-all');
    await settle();
    expect(mine['notifications:read']).toEqual([{ id: first }, { all: true }]);
    expect(other['notifications:read']).toHaveLength(0);
  });

  it('thả cảm xúc bình luận → tác giả bình luận và chủ bài nhận comment:update (người thả thì không)', async () => {
    const owner = await signUp(app);
    const commenter = await signUp(app);
    const reactor = await signUp(app);
    const post = (await api(owner).post('/api/posts').send({ content: 'Bài viết' })).body.post;
    const comment = (await api(commenter).post('/api/comments').send({ postId: post.id, content: 'Bình luận hay' })).body.comment;
    const inbox = { owner: await listen(owner, ['comment:update']), commenter: await listen(commenter, ['comment:update']), reactor: await listen(reactor, ['comment:update']) };
    await api(reactor).post(`/api/comments/${comment.id}/react`).send({ type: 'love' });
    await settle();
    for (const who of [inbox.owner, inbox.commenter]) {
      const payload = who['comment:update'][0] as { postId: string; comment: { id: string; reactions?: { type: string }[] } };
      expect(payload).toMatchObject({ postId: post.id, comment: { id: comment.id } });
      expect(payload.comment.reactions?.[0].type).toBe('love');
    }
    expect(inbox.reactor['comment:update']).toHaveLength(0);
  });

  it('chủ bài tự thả cảm xúc bình luận của mình: không nhận lại sự kiện; bình luận bài đã xoá vẫn hoạt động', async () => {
    const owner = await signUp(app);
    const post = (await api(owner).post('/api/posts').send({ content: 'Bài viết' })).body.post;
    const comment = (await api(owner).post('/api/comments').send({ postId: post.id, content: 'Tự bình luận' })).body.comment;
    const inbox = await listen(owner, ['comment:update']);
    await api(owner).post(`/api/comments/${comment.id}/like`);
    await settle();
    expect(inbox['comment:update']).toHaveLength(0);
    await PostModel.deleteOne({ _id: post.id });
    expect((await api(owner).post(`/api/comments/${comment.id}/like`)).status).toBe(200);
  });
});

