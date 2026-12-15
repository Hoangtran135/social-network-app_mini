import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import { Socket } from 'socket.io-client';
import request from 'supertest';
import mongoose from 'mongoose';
import type { Express } from 'express';
import { setupSocketServer } from '../../server/socketServer';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, TestUser } from './helpers';
import { PostModel } from '../../server/models/Post';
import { UserModel } from '../../server/models/User';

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

