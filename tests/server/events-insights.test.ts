import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import { Socket } from 'socket.io-client';
import request from 'supertest';
import mongoose from 'mongoose';
import type { Express } from 'express';
import { setupSocketServer } from '../../server/socketServer';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, bogusId, TestUser } from './helpers';
import { PostModel } from '../../server/models/Post';
import { UserModel } from '../../server/models/User';
import { PageFollowModel } from '../../server/models/PageFollow';

// "Vì sao tôi thấy bài này", chống spam trong gợi ý, sự kiện của nhóm (tạo / tham gia / quan tâm / xoá, realtime) và thống kê của trang.

let app: Express;
let server: http.Server;
const sockets: Socket[] = [];
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
  server = http.createServer(app);
  setupSocketServer(server);
  await new Promise<void>((resolve) => server.listen(0, resolve));
});
afterAll(async () => {
  sockets.forEach((s) => s.disconnect());
  await new Promise((resolve) => server.close(resolve));
  await disconnectTestDb();
});

const api = (u: Pick<TestUser, 'token'>) => as(app, u);
const post = async (u: TestUser, content: string) => (await api(u).post('/api/posts').send({ content })).body.post as { id: string };
type Rec = { id: string; content: string; why: string[]; exploration?: boolean };
const feed = async (u: Pick<TestUser, 'token'>, q = '?limit=100') => (await api(u).get(`/api/posts/recommended${q}`)).body.posts as Rec[];
const register = async (extra: Record<string, unknown>) => {
  const n = Math.random().toString(36).slice(2, 8);
  const res = await request(app).post('/api/auth/register').send({ name: 'Người mới', username: `u_${n}`, email: `u_${n}@t.vn`, password: 'secret123', ...extra });
  return { id: res.body.user.id as string, token: res.body.token as string } as TestUser;
};

describe('"Vì sao tôi thấy bài này" (why)', () => {
  it('bài hợp sở thích: "Bạn quan tâm …"; bài của bạn bè: "Bài của bạn bè"; bài mới đăng: "Bài mới đăng"; tối đa 3 lý do', async () => {
    const author = await signUp(app);
    const viewer = await register({ interests: ['lam-dep'] });
    const beauty = await post(author, 'Routine chăm da và kem chống nắng mỗi ngày');
    const list = await feed(viewer);
    const why = list.find((p) => p.id === beauty.id)!.why;
    expect(why[0]).toBe('Bạn quan tâm Làm đẹp');
    expect(why).toContain('Bài mới đăng');
    expect(why.length).toBeLessThanOrEqual(3);

    const friend = await signUp(app);
    await api(friend).post('/api/friends/requests').send({ targetUserId: viewer.id }).then((r) => api(viewer).post(`/api/friends/requests/${r.body.request.id}/accept`));
    const friendPost = await post(friend, 'Hôm nay trời đẹp');
    expect((await feed(viewer)).find((p) => p.id === friendPost.id)!.why).toContain('Bài của bạn bè');
  });

  it('người đang theo dõi: "Bạn đang theo dõi người đăng"; bài nhiều tương tác: "Đang được nhiều người quan tâm"; không có căn cứ: câu chung', async () => {
    const author = await signUp(app);
    const fans = await Promise.all([signUp(app), signUp(app), signUp(app)]);
    const viewer = await signUp(app);
    await api(viewer).post(`/api/users/${author.id}/follow`);
    const hot = await post(author, 'Bài nhiều người thích');
    for (const f of fans) await api(f).post(`/api/posts/${hot.id}/react`).send({ type: 'love' });
    const why = (await feed(viewer)).find((p) => p.id === hot.id)!.why;
    expect(why).toContain('Bạn đang theo dõi người đăng');
    expect(why).toContain('Đang được nhiều người quan tâm');

    const loner = await signUp(app);
    await PostModel.collection.updateOne({ _id: new mongoose.Types.ObjectId((await post(loner, 'Bài cũ rích')).id) }, { $set: { createdAt: new Date(Date.now() - 20 * 86_400_000) } });
    const stranger = await signUp(app);
    const oldList = await feed(stranger);
    expect(oldList.find((p) => p.content === 'Bài cũ rích')!.why).toEqual(['Gợi ý chung dành cho bạn']);
  });

  it('bài khám phá có lý do đầu tiên là "Khám phá chủ đề mới ngoài sở thích của bạn"', async () => {
    const author = await signUp(app);
    const viewer = await register({ interests: ['lam-dep'] });
    for (let i = 0; i < 12; i++) await post(author, `Mẹo trang điểm và chăm da số ${i} cho da dầu`);
    for (let i = 0; i < 4; i++) await post(author, `Cuối tuần chơi game rank cùng đội ${i}`);
    const explored = (await feed(viewer)).filter((p) => p.exploration);
    expect(explored.length).toBeGreaterThan(0);
    expect(explored.every((p) => p.why[0] === 'Khám phá chủ đề mới ngoài sở thích của bạn')).toBe(true);
  });
});

describe('Chống spam / nội dung kém chất lượng trong gợi ý', () => {
  it('bài bị báo cáo (đang chờ xử lý) bị hạ xuống dưới bài tương đương; báo cáo đã xử lý thì không phạt', async () => {
    const authorA = await signUp(app);
    const authorB = await signUp(app);
    const reporters = await Promise.all([signUp(app), signUp(app)]);
    const viewer = await signUp(app);
    const reported = await post(authorA, 'Bài bị nhiều người báo cáo');
    const clean = await post(authorB, 'Bài bình thường không ai báo cáo');
    for (const r of reporters) await api(r).post('/api/reports').send({ targetType: 'post', targetId: reported.id, reason: 'spam' });
    let ids = (await feed(viewer)).map((p) => p.id);
    expect(ids.indexOf(clean.id)).toBeLessThan(ids.indexOf(reported.id));

    const admin = await signUp(app);
    await UserModel.updateOne({ _id: admin.id }, { role: 'admin' });
    const reports = (await api(admin).get('/api/admin/reports?status=pending&limit=100')).body.reports as { id: string; targetId: string }[];
    for (const r of reports.filter((x) => x.targetId === reported.id)) await api(admin).patch(`/api/admin/reports/${r.id}`).send({ status: 'dismissed' });
    ids = (await feed(viewer)).map((p) => p.id);
    expect(ids.indexOf(reported.id) - ids.indexOf(clean.id)).toBeLessThanOrEqual(2); // đã bỏ qua báo cáo → không còn bị phạt, trở lại sát bài tương đương (chỉ kém vì cũ hơn một chút)
  });

  it('tác giả đăng dồn quá nhiều bài trong thời gian ngắn bị trừ điểm so với người đăng bình thường', async () => {
    const spammer = await signUp(app);
    const normal = await signUp(app);
    const viewer = await signUp(app);
    const normalPost = await post(normal, 'Một bài bình thường duy nhất');
    for (let i = 0; i < 12; i++) await post(spammer, `Bài dồn dập số ${i}`);
    const list = await feed(viewer);
    const spamIndexes = list.filter((p) => p.content.startsWith('Bài dồn dập')).map((p) => list.indexOf(p));
    // bài bình thường (đăng trước) vẫn nằm trên phần lớn bài dồn dập
    expect(list.findIndex((p) => p.id === normalPost.id)).toBeLessThan(spamIndexes.filter((i) => i > 0).sort((a, b) => a - b)[6]);
  });

  it('bài của tài khoản bị khoá không được gợi ý', async () => {
    const bad = await signUp(app);
    const viewer = await signUp(app);
    const p = await post(bad, 'Bài của người sắp bị khoá');
    expect((await feed(viewer)).map((x) => x.id)).toContain(p.id);
    await UserModel.updateOne({ _id: bad.id }, { banned: true });
    expect((await feed(viewer)).map((x) => x.id)).not.toContain(p.id);
  });
});

describe('Thống kê của trang (/api/pages/:id/insights)', () => {
  it('chỉ quản trị viên xem; trả đủ 14 ngày, người theo dõi mới theo ngày, tổng tương tác, 3 bài nổi bật, điểm đánh giá', async () => {
    const owner = await signUp(app);
    const fans = await Promise.all(Array.from({ length: 5 }, () => signUp(app)));
    const page = (await api(owner).post('/api/pages').send({ name: 'Trang thống kê' })).body.page as { id: string };
    for (const f of fans) await api(f).post(`/api/pages/${page.id}/follow`);
    // lùi 2 người theo dõi về hôm kia và 1 người về 30 ngày trước (ngoài khoảng 14 ngày)
    const follows = await PageFollowModel.find({ page: page.id }).sort({ createdAt: 1 });
    await PageFollowModel.collection.updateOne({ _id: follows[0]._id }, { $set: { createdAt: new Date(Date.now() - 2 * 86_400_000) } });
    await PageFollowModel.collection.updateOne({ _id: follows[1]._id }, { $set: { createdAt: new Date(Date.now() - 2 * 86_400_000) } });
    await PageFollowModel.collection.updateOne({ _id: follows[2]._id }, { $set: { createdAt: new Date(Date.now() - 30 * 86_400_000) } });

    const big = (await api(owner).post(`/api/pages/${page.id}/posts`).send({ content: 'Bài nổi bật nhất' })).body.post;
    const mid = (await api(owner).post(`/api/pages/${page.id}/posts`).send({ content: 'Bài vừa vừa' })).body.post;
    for (let i = 0; i < 4; i++) await api(owner).post(`/api/pages/${page.id}/posts`).send({ content: `Bài thường ${i}` });
    for (const f of fans) await api(f).post(`/api/posts/${big.id}/react`).send({ type: 'like' });
    await api(fans[0]).post(`/api/posts/${big.id}/share`).send({});
    await api(fans[1]).post('/api/comments').send({ postId: mid.id, content: 'Hay' });
    await api(fans[2]).post(`/api/pages/${page.id}/reviews`).send({ rating: 4 });

    expect((await api(fans[0]).get(`/api/pages/${page.id}/insights`)).status).toBe(403);
    expect((await request(app).get(`/api/pages/${page.id}/insights`)).status).toBe(401);
    expect((await api(owner).get(`/api/pages/${bogusId}/insights`)).status).toBe(404);

    const res = (await api(owner).get(`/api/pages/${page.id}/insights`)).body;
    expect(res.followers).toHaveLength(14);
    expect(res.followers.every((d: { date: string }) => /^\d{4}-\d{2}-\d{2}$/.test(d.date))).toBe(true);
    expect(res.followers.map((d: { date: string }) => d.date)).toEqual([...res.followers.map((d: { date: string }) => d.date)].sort());
    expect(res.newFollowers).toBe(4); // 5 theo dõi − 1 người ngoài 14 ngày
    expect(res.followers.reduce((s: number, d: { count: number }) => s + d.count, 0)).toBe(4);
    expect(res.followers.at(-1).count).toBe(2); // hôm nay: 2 người; hôm kia: 2 người
    expect(res.followers.at(-3).count).toBe(2);
    expect(res.totals).toEqual({ followers: 5, posts: 6, reactions: 5, comments: 1, shares: 1 });
    expect(res.topPosts.map((p: { content: string }) => p.content).slice(0, 2)).toEqual(['Bài nổi bật nhất', 'Bài vừa vừa']);
    expect(res.topPosts).toHaveLength(3);
    expect(res.topPosts[0]).toMatchObject({ reactions: 5 });
    expect(res.rating).toEqual({ avg: 4, count: 1 });
  });

  it('trang chưa có gì → toàn số 0, không lỗi', async () => {
    const owner = await signUp(app);
    const page = (await api(owner).post('/api/pages').send({ name: 'Trang trống' })).body.page;
    const res = (await api(owner).get(`/api/pages/${page.id}/insights`)).body;
    expect(res).toMatchObject({ newFollowers: 0, totals: { followers: 0, posts: 0, reactions: 0, comments: 0, shares: 0 }, topPosts: [], rating: { avg: 0, count: 0 } });
    expect(res.followers).toHaveLength(14);
  });
});
