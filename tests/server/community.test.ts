import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';
import { io as connect, Socket } from 'socket.io-client';
import request from 'supertest';
import mongoose from 'mongoose';
import type { Express } from 'express';
import { setupSocketServer } from '../../server/socketServer';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, befriend, TestUser } from './helpers';
import { PostModel } from '../../server/models/Post';
import { resetTrendingCache } from '../../server/routes/trending.routes';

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
const mkGroup = async (owner: TestUser, data: Record<string, unknown> = {}) => (await api(owner).post('/api/groups').send({ name: 'Nhóm thử', ...data })).body.group as { id: string; topics: string[] };
const addMember = async (g: { id: string }, owner: TestUser, u: TestUser, role?: 'admin') => {
  await api(u).post(`/api/groups/${g.id}/join`).send({});
  await api(owner).post(`/api/groups/${g.id}/members/${u.id}/approve`);
  if (role) await api(owner).patch(`/api/groups/${g.id}/members/${u.id}`).send({ role });
};
const mkPage = async (owner: TestUser, data: Record<string, unknown> = {}) => (await api(owner).post('/api/pages').send({ name: 'Trang thử', ...data })).body.page as { id: string; topics: string[] };
/** Người vừa đăng ký qua API (chỉ có token + user) → dạng TestUser tối thiểu để dùng với các helper. */
const asUser = (reg: { token: string; user: { id: string } }) => ({ id: reg.user.id, token: reg.token }) as TestUser;

describe('Chủ đề của nhóm / trang và gợi ý theo sở thích', () => {
  it('tự gán chủ đề theo tên + mô tả; chọn tay thì dùng; sửa tên → gán lại; sửa không liên quan → giữ', async () => {
    const owner = await signUp(app);
    expect((await mkGroup(owner, { name: 'Hội yêu du lịch bụi', description: 'Chia sẻ lịch trình phượt' })).topics).toEqual(['du-lich']);
    expect((await mkGroup(owner, { name: 'Nhóm trò chuyện', topics: ['game', 'sach'] })).topics).toEqual(['game', 'sach']);
    const g = await mkGroup(owner, { name: 'Nhóm nấu ăn tại nhà', description: 'Công thức mỗi ngày' });
    expect(g.topics).toContain('am-thuc');
    const renamed = await api(owner).patch(`/api/groups/${g.id}`).send({ name: 'Nhóm chạy bộ mỗi sáng', description: 'Tập thể thao' });
    expect(renamed.body.group.topics).toEqual(['the-thao']);
    expect((await api(owner).patch(`/api/groups/${g.id}`).send({ postApproval: true })).body.group.topics).toEqual(['the-thao']);
    expect((await mkPage(owner, { name: 'Tiệm cà phê Góc Phố', description: 'Bánh ngọt, trà sữa' })).topics).toContain('am-thuc');
    expect((await api(owner).post('/api/groups').send({ name: 'Xx', topics: ['bay-gio'] })).status).toBe(400);
  });

  it('lọc danh sách nhóm / trang theo chủ đề (?topic=)', async () => {
    const owner = await signUp(app);
    const viewer = await signUp(app);
    const travel = await mkGroup(owner, { name: 'Du lịch Đà Lạt', description: 'Chuyến đi, khách sạn' });
    await mkGroup(owner, { name: 'Lập trình React', description: 'Công nghệ, code' });
    const ids = ((await api(viewer).get('/api/groups?topic=du-lich')).body.groups as { id: string }[]).map((g) => g.id);
    expect(ids).toContain(travel.id);
    expect(((await api(viewer).get('/api/groups?topic=du-lich')).body.groups as { topics: string[] }[]).every((g) => g.topics.includes('du-lich'))).toBe(true);
    expect((await api(viewer).get('/api/groups?topic=khong-co')).status).toBe(200); // chủ đề lạ → bỏ qua, không lỗi
    const page = await mkPage(owner, { name: 'Du lịch Việt Xanh', description: 'Tour trong nước' });
    expect(((await api(viewer).get('/api/pages?topic=du-lich')).body.pages as { id: string }[]).map((p) => p.id)).toContain(page.id);
  });

  it('GET /groups/suggested: nhóm hợp sở thích + có bạn bè tham gia lên đầu, kèm lý do; không gồm nhóm đã tham gia / đang chờ duyệt', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    const viewer = (await request(app).post('/api/auth/register').send({ name: 'Mê du lịch', username: `ml_${Date.now()}`, email: `ml_${Date.now()}@t.vn`, password: 'secret123', interests: ['du-lich'] })).body;
    const match = await mkGroup(owner, { name: 'Phượt khắp Việt Nam', description: 'Du lịch, chuyến đi' });
    const withFriend = await mkGroup(owner, { name: 'Nhóm tám chuyện' });
    const joined = await mkGroup(owner, { name: 'Du lịch đã tham gia' });
    const waiting = await mkGroup(owner, { name: 'Du lịch đang chờ' });
    await api(friend).post('/api/friends/requests').send({ targetUserId: viewer.user.id }).then(async (r) => api(viewer).post(`/api/friends/requests/${r.body.request.id}/accept`));
    await addMember(withFriend, owner, friend);
    await addMember(joined, owner, asUser(viewer));
    await api(viewer).post(`/api/groups/${waiting.id}/join`).send({});

    const res = (await api(viewer).get('/api/groups/suggested?limit=50')).body.groups as { id: string; reasons: string[]; myStatus: string | null }[];
    const ids = res.map((g) => g.id);
    expect(ids).toContain(match.id);
    expect(ids).not.toContain(joined.id);
    expect(ids).not.toContain(waiting.id);
    expect(res.find((g) => g.id === match.id)?.reasons).toEqual(['Cùng quan tâm: Du lịch']);
    expect(res.find((g) => g.id === withFriend.id)?.reasons).toEqual(['1 bạn bè đã tham gia']);
    expect(ids.indexOf(match.id)).toBeLessThan(ids.indexOf(withFriend.id));
    expect(res.every((g) => g.myStatus === null)).toBe(true);
    expect((await api(viewer).get('/api/groups/suggested?limit=1')).body.groups).toHaveLength(1);
  });

  it('GET /pages/suggested: trang hợp sở thích + bạn bè đang theo dõi lên đầu; loại trang đã theo dõi / mình quản trị', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    const viewer = (await request(app).post('/api/auth/register').send({ name: 'Mê sách', username: `ms_${Date.now()}`, email: `ms_${Date.now()}@t.vn`, password: 'secret123', interests: ['sach'] })).body;
    const match = await mkPage(owner, { name: 'Nhà sách Trẻ', description: 'Sách hay, tác giả mới' });
    const withFriend = await mkPage(owner, { name: 'Tiệm hoa' });
    const followed = await mkPage(owner, { name: 'Sách đã theo dõi', description: 'Sách' });
    const mine = await mkPage(asUser(viewer), { name: 'Trang của tôi' });
    await api(friend).post('/api/friends/requests').send({ targetUserId: viewer.user.id }).then(async (r) => api(viewer).post(`/api/friends/requests/${r.body.request.id}/accept`));
    await api(friend).post(`/api/pages/${withFriend.id}/follow`);
    await api(viewer).post(`/api/pages/${followed.id}/follow`);
    const res = (await api(viewer).get('/api/pages/suggested?limit=50')).body.pages as { id: string; reasons: string[] }[];
    const ids = res.map((p) => p.id);
    expect(ids).toContain(match.id);
    for (const gone of [followed.id, mine.id]) expect(ids).not.toContain(gone);
    expect(res.find((p) => p.id === match.id)?.reasons).toEqual(['Cùng quan tâm: Sách']);
    expect(res.find((p) => p.id === withFriend.id)?.reasons).toEqual(['1 bạn bè đang theo dõi']);
  });

  it('gợi ý kết bạn thêm lý do: chung nhóm, cùng trang theo dõi, cùng nơi sống', async () => {
    const me = await signUp(app);
    const mate = await signUp(app);
    const fan = await signUp(app);
    const local = await signUp(app);
    const owner = await signUp(app);
    await api(me).patch('/api/users/me').send({ location: 'Huế' });
    await api(local).patch('/api/users/me').send({ location: 'huế' });
    const group = await mkGroup(owner);
    await addMember(group, owner, me);
    await addMember(group, owner, mate);
    const page = await mkPage(owner);
    await api(me).post(`/api/pages/${page.id}/follow`);
    await api(fan).post(`/api/pages/${page.id}/follow`);
    const list = (await api(me).get('/api/friends/suggestions?limit=30')).body.users as { id: string; suggestionReasons: string[] }[];
    expect(list.find((u) => u.id === mate.id)?.suggestionReasons).toEqual(['1 nhóm chung']);
    expect(list.find((u) => u.id === fan.id)?.suggestionReasons).toEqual(['1 trang cùng theo dõi']);
    expect(list.find((u) => u.id === local.id)?.suggestionReasons).toEqual(['Cùng sống ở Huế']);
    const ids = list.map((u) => u.id);
    expect(ids.indexOf(mate.id)).toBeLessThan(ids.indexOf(local.id));
  });
});

describe('Xu hướng (/api/trending)', () => {
  it('đếm chủ đề và hashtag của bài công khai trong 48 giờ; bỏ bài riêng tư, bài nhóm, reel, bài quá cũ; kết quả được nhớ 60 giây', async () => {
    await PostModel.deleteMany({});
    resetTrendingCache();
    const a = await signUp(app);
    const b = await signUp(app);
    const post = (u: TestUser, content: string, extra: Record<string, unknown> = {}) => api(u).post('/api/posts').send({ content, ...extra });
    for (let i = 0; i < 3; i++) await post(a, `Thử màu son mới số ${i} #lamdep #son`);
    await post(b, 'Review sách hay #sach');
    await post(a, 'Màu son riêng tư #lamdep', { privacy: 'only_me' });
    await api(a).post('/api/reels').send({ video: '/uploads/v.mp4', caption: 'Reel #lamdep' });
    const g = await mkGroup(a);
    await api(a).post(`/api/groups/${g.id}/posts`).send({ content: 'Bài nhóm #lamdep' });
    const old = (await post(a, 'Bài cũ về chạy bộ #chaybo')).body.post;
    await PostModel.collection.updateOne({ _id: new mongoose.Types.ObjectId(old.id) }, { $set: { createdAt: new Date(Date.now() - 5 * 86_400_000) } });

    const res = (await api(b).get('/api/trending')).body;
    expect(res.topics[0]).toEqual({ id: 'lam-dep', label: 'Làm đẹp', count: 3 });
    expect(res.topics.find((t: { id: string }) => t.id === 'sach')).toMatchObject({ count: 1 });
    expect(res.topics.some((t: { id: string }) => t.id === 'the-thao')).toBe(false);
    expect(res.hashtags[0]).toEqual({ tag: 'lamdep', count: 3 });
    expect(res.hashtags.map((h: { tag: string }) => h.tag)).not.toContain('chaybo');

    await post(b, 'Thêm bài về game #game'); // vẫn trong thời gian nhớ → chưa thấy
    expect((await api(b).get('/api/trending')).body.topics.some((t: { id: string }) => t.id === 'game')).toBe(false);
    resetTrendingCache();
    expect((await api(b).get('/api/trending')).body.topics.some((t: { id: string }) => t.id === 'game')).toBe(true);
    expect((await request(app).get('/api/trending')).status).toBe(401);
  });

  it('chưa có bài nào → danh sách rỗng, không lỗi', async () => {
    await PostModel.deleteMany({});
    resetTrendingCache();
    const a = await signUp(app);
    expect((await api(a).get('/api/trending')).body).toEqual({ topics: [], hashtags: [] });
    resetTrendingCache();
  });
});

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

describe('Bạn bè ảnh hưởng gợi ý nhóm', () => {
  it('befriend helper vẫn hoạt động cùng các route mới (kiểm tra hồi quy)', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    await befriend(app, a, b);
    expect((await api(a).get('/api/groups/suggested')).status).toBe(200);
    expect((await api(a).get('/api/pages/suggested')).status).toBe(200);
  });
});
