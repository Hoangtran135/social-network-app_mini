import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import type { Express } from 'express';
import { buildApp, connectTestDb, disconnectTestDb, signUp, signUpWithProfile, as, TestUser } from './helpers';
import { SignalModel } from '../../server/models/Signal';
import { getInterestProfile, signalWeight, WEIGHTS } from '../../server/recommend';

// Cử chỉ của người dùng (xem, dừng lại đọc, bấm, lưu, chia sẻ, ẩn, không quan tâm) → hồ sơ sở thích → bảng tin "Dành cho bạn":
// giảm dần theo thời gian, tín hiệu âm, phạt bài đã xem, đa dạng hoá, chèn bài khám phá, người mới ưu tiên bài thịnh hành.

let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

const api = (u: Pick<TestUser, 'token'>) => as(app, u);
const oid = (id: string) => new mongoose.Types.ObjectId(id);
type Ev = { postId: string; type: string; ms?: number };
const send = (u: TestUser, events: Ev[]) => api(u).post('/api/signals').send({ events });
const post = async (u: TestUser, content: string, extra: Record<string, unknown> = {}) => (await api(u).post('/api/posts').send({ content, ...extra })).body.post as { id: string; topics: string[] };
const feed = async (u: Pick<TestUser, 'token'>, q = '?limit=100') =>
  (await api(u).get(`/api/posts/recommended${q}`)).body.posts as { id: string; content: string; topics: string[]; matchedTopics: string[]; exploration?: boolean }[];
/** Ghi tín hiệu với thời điểm tuỳ ý (createdAt không sửa được qua mongoose → ghi thẳng). */
const oldSignal = (user: string, postId: string, type: string, topics: string[], daysAgo: number, ms?: number) =>
  SignalModel.collection.insertOne({ user: oid(user), post: oid(postId), type, topics, ms, createdAt: new Date(Date.now() - daysAgo * 86_400_000) });

describe('signalWeight', () => {
  it('xem < bấm < lưu < chia sẻ; dừng lại đọc tăng theo thời gian và có trần; ẩn / không quan tâm là điểm âm', () => {
    expect(signalWeight('view')).toBe(WEIGHTS.view);
    expect(signalWeight('click')).toBe(WEIGHTS.click);
    expect(signalWeight('save')).toBe(WEIGHTS.save);
    expect(signalWeight('share')).toBe(WEIGHTS.share);
    expect(signalWeight('dwell', 0)).toBe(0);
    expect(signalWeight('dwell', 5000)).toBeCloseTo(WEIGHTS.dwellMax / 2);
    expect(signalWeight('dwell', 999_999)).toBe(WEIGHTS.dwellMax);
    expect(signalWeight('hide')).toBeLessThan(0);
    expect(signalWeight('not_interested')).toBeLessThan(signalWeight('hide'));
    expect(WEIGHTS.view).toBeLessThan(WEIGHTS.click);
    expect(WEIGHTS.click).toBeLessThan(WEIGHTS.save);
    expect(WEIGHTS.save).toBeLessThan(WEIGHTS.share);
  });
});

describe('POST /api/signals', () => {
  it('ghi theo lô view / dwell / click kèm chủ đề của bài; chỉ dwell mới lưu thời lượng', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const p = await post(author, 'Routine chăm da và kem chống nắng mỗi ngày');
    const res = await send(viewer, [{ postId: p.id, type: 'view' }, { postId: p.id, type: 'dwell', ms: 4200 }, { postId: p.id, type: 'click', ms: 999 }]);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, recorded: 3 });
    const rows = await SignalModel.find({ user: viewer.id }).sort({ createdAt: 1 }).lean();
    expect(rows.map((r: { type: string }) => r.type).sort()).toEqual(['click', 'dwell', 'view']);
    expect(rows.find((r: { type: string }) => r.type === 'dwell')).toMatchObject({ ms: 4200, topics: ['lam-dep'] });
    expect(rows.find((r: { type: string }) => r.type === 'click').ms).toBeUndefined();
  });

  it('bỏ qua bài của chính mình và bài không tồn tại; không lỗi', async () => {
    const a = await signUp(app);
    const mine = await post(a, 'Bài của tôi');
    const res = await send(a, [{ postId: mine.id, type: 'view' }, { postId: '64b0f0f0f0f0f0f0f0f0f0f0', type: 'view' }]);
    expect(res.body.recorded).toBe(0);
    expect(await SignalModel.countDocuments({ user: a.id })).toBe(0);
  });

  it('dữ liệu sai → 400: rỗng, quá 50, loại lạ, id sai, thời lượng âm / quá lớn; chưa đăng nhập → 401', async () => {
    const a = await signUp(app);
    const id = '64b0f0f0f0f0f0f0f0f0f0f0';
    expect((await send(a, [])).status).toBe(400);
    expect((await send(a, Array.from({ length: 51 }, () => ({ postId: id, type: 'view' })))).status).toBe(400);
    expect((await send(a, [{ postId: id, type: 'like' }])).status).toBe(400);
    expect((await send(a, [{ postId: 'abc', type: 'view' }])).status).toBe(400);
    expect((await send(a, [{ postId: id, type: 'dwell', ms: -1 }])).status).toBe(400);
    expect((await send(a, [{ postId: id, type: 'dwell', ms: 9_999_999 }])).status).toBe(400);
    expect((await request(app).post('/api/signals').send({ events: [{ postId: id, type: 'view' }] })).status).toBe(401);
  });

  it('"không quan tâm" ẩn bài khỏi bảng tin của người đó (bài vẫn còn với người khác)', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const other = await signUp(app);
    const p = await post(author, 'Chạy bộ buổi sáng, pace khá ổn');
    await send(viewer, [{ postId: p.id, type: 'not_interested' }]);
    expect((await feed(viewer)).map((x) => x.id)).not.toContain(p.id);
    expect(((await api(viewer).get('/api/posts')).body.posts as { id: string }[]).map((x) => x.id)).not.toContain(p.id);
    expect((await feed(other)).map((x) => x.id)).toContain(p.id);
  });

  it('ẩn bài / lưu bài / chia sẻ tự ghi tín hiệu (không cần client gửi); bỏ lưu thì không ghi thêm', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const p = await post(author, 'Mèo nhà mình rất hay ngủ');
    await api(viewer).post(`/api/posts/${p.id}/save`);
    await api(viewer).post(`/api/posts/${p.id}/save`); // bỏ lưu
    await api(viewer).post(`/api/posts/${p.id}/share`).send({});
    await api(viewer).post(`/api/posts/${p.id}/hide`);
    const types = (await SignalModel.find({ user: viewer.id }).lean()).map((r: { type: string }) => r.type).sort();
    expect(types).toEqual(['hide', 'save', 'share']);
  });
});

describe('Hồ sơ sở thích từ cử chỉ', () => {
  it('lưu / chia sẻ cộng điểm; ẩn / không quan tâm trừ điểm (chủ đề bị né có điểm âm)', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const pet = await post(author, 'Mèo nhà mình rất đáng yêu');
    const game = await post(author, 'Leo rank game cả đêm');
    await send(viewer, [{ postId: pet.id, type: 'view' }, { postId: pet.id, type: 'click' }]);
    await api(viewer).post(`/api/posts/${pet.id}/save`);
    await send(viewer, [{ postId: game.id, type: 'not_interested' }]);
    const profile = await getInterestProfile(viewer.id);
    expect(profile.get('thu-cung')).toBeCloseTo(WEIGHTS.view + WEIGHTS.click + WEIGHTS.save, 1);
    expect(profile.get('game')).toBeCloseTo(WEIGHTS.notInterested, 1);
  });

  it('tín hiệu giảm một nửa sau 14 ngày; bài cũ vẫn có ích nhưng ít hơn', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const p = await post(author, 'Mèo nhà mình rất đáng yêu');
    await oldSignal(viewer.id, p.id, 'save', ['thu-cung'], 14);
    expect((await getInterestProfile(viewer.id)).get('thu-cung')).toBeCloseTo(WEIGHTS.save / 2, 1);
    const fresh = await signUp(app);
    await oldSignal(fresh.id, p.id, 'save', ['thu-cung'], 0);
    expect((await getInterestProfile(fresh.id)).get('thu-cung')).toBeCloseTo(WEIGHTS.save, 1);
  });

  it('thả cảm xúc → ghi hành vi "react" (một lần); đổi loại cảm xúc không ghi thêm; bỏ cảm xúc thì xoá', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const p = await post(author, 'Mèo nhà mình rất đáng yêu');
    const reacts = async () => SignalModel.countDocuments({ user: viewer.id, post: p.id, type: 'react' });
    await api(viewer).post(`/api/posts/${p.id}/react`).send({ type: 'like' });
    expect(await reacts()).toBe(1);
    expect((await getInterestProfile(viewer.id)).get('thu-cung')).toBeCloseTo(WEIGHTS.reaction, 1);
    await api(viewer).post(`/api/posts/${p.id}/react`).send({ type: 'love' }); // đổi loại
    expect(await reacts()).toBe(1);
    await api(viewer).post(`/api/posts/${p.id}/react`).send({ type: 'love' }); // bấm lại đúng loại = bỏ
    expect(await reacts()).toBe(0);
    expect((await getInterestProfile(viewer.id)).get('thu-cung')).toBeUndefined();
  });

  it('thả cảm xúc vào bài của chính mình không tính là sở thích', async () => {
    const me = await signUp(app);
    const p = await post(me, 'Mèo nhà mình rất đáng yêu');
    await api(me).post(`/api/posts/${p.id}/react`).send({ type: 'like' });
    expect(await SignalModel.countDocuments({ user: me.id, type: 'react' })).toBe(0);
  });

  it('cảm xúc tính theo LÚC bấm: bấm 14 ngày trước chỉ còn một nửa điểm, dù bài mới hay cũ', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const p = await post(author, 'Mèo nhà mình rất đáng yêu');
    await oldSignal(viewer.id, p.id, 'react', ['thu-cung'], 14);
    expect((await getInterestProfile(viewer.id)).get('thu-cung')).toBeCloseTo(WEIGHTS.reaction / 2, 1);
    expect(signalWeight('react')).toBe(WEIGHTS.reaction);
  });

  it('dừng lại đọc lâu hơn → điểm cao hơn', async () => {
    const author = await signUp(app);
    const quick = await signUp(app);
    const long = await signUp(app);
    const p = await post(author, 'Mèo nhà mình rất đáng yêu');
    await send(quick, [{ postId: p.id, type: 'dwell', ms: 3000 }]);
    await send(long, [{ postId: p.id, type: 'dwell', ms: 9000 }]);
    expect((await getInterestProfile(long.id)).get('thu-cung')!).toBeGreaterThan((await getInterestProfile(quick.id)).get('thu-cung')!);
  });
});

describe('Xếp hạng nâng cao', () => {
  it('chủ đề bị né (ẩn / không quan tâm) bị đẩy xuống dưới bài cùng độ mới nhưng chủ đề khác', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const noisy = await post(author, 'Leo rank game cả đêm, đồ hoạ đẹp');
    await send(viewer, [{ postId: noisy.id, type: 'not_interested' }]);
    const avoided = await post(author, 'Cày game esports tối nay cùng đội');
    const neutral = await post(author, 'Quán phở sáng nay nước dùng rất ngon');
    const ids = (await feed(viewer)).map((p) => p.id);
    expect(ids.indexOf(neutral.id)).toBeLessThan(ids.indexOf(avoided.id));
  });

  it('bài đã xem trong 2 ngày qua bị hạ xuống so với bài chưa xem tương đương', async () => {
    const authorA = await signUp(app);
    const authorB = await signUp(app);
    const viewer = await signUp(app);
    const seen = await post(authorA, 'Hôm nay trời nắng đẹp');
    const unseen = await post(authorB, 'Hôm nay trời mưa to');
    await send(viewer, [{ postId: seen.id, type: 'view' }]);
    const ids = (await feed(viewer)).map((p) => p.id);
    expect(ids.indexOf(unseen.id)).toBeLessThan(ids.indexOf(seen.id));
  });

  it('đa dạng hoá: một tác giả đăng liền nhiều bài không chiếm trọn đầu bảng tin', async () => {
    const spammer = await signUp(app);
    const others = await Promise.all([signUp(app), signUp(app), signUp(app)]);
    const viewer = await signUp(app);
    for (let i = 0; i < 6; i++) await post(spammer, `Bài số ${i} của người đăng dồn`);
    for (const [i, o] of others.entries()) await post(o, `Bài của người khác ${i}`);
    // DB test dùng chung với các test khác → chỉ xét 9 bài của test này, giữ nguyên thứ tự trên bảng tin
    const ours = (await feed(viewer, '?limit=100')).map((p) => p.content).filter((c) => c.startsWith('Bài số') || c.startsWith('Bài của người khác'));
    const first5 = ours.slice(0, 5);
    expect(first5.filter((c) => c.startsWith('Bài số')).length).toBeLessThan(5);
    expect(first5.some((c) => c.startsWith('Bài của người khác'))).toBe(true);
  });

  it('chèn bài KHÁM PHÁ (chủ đề ngoài sở thích) khi đã có sở thích; người mới tinh thì không', async () => {
    const author = await signUp(app);
    const viewer = await signUpWithProfile(app, { interests: ['lam-dep'] });
    for (let i = 0; i < 12; i++) await post(author, `Mẹo trang điểm và chăm da số ${i} cho da dầu`);
    for (let i = 0; i < 4; i++) await post(author, `Cuối tuần chơi game rank cùng đội ${i}`);
    const list = await feed(viewer, '?limit=30');
    const explored = list.filter((p) => p.exploration);
    expect(explored.length).toBeGreaterThan(0);
    expect(explored.every((p) => p.matchedTopics.length === 0 && p.topics.length > 0)).toBe(true);
    expect(list.findIndex((p) => p.exploration)).toBeLessThan(10); // cứ ~7 bài có một bài khám phá

    const fresh = await signUp(app);
    expect((await feed(fresh)).some((p) => p.exploration)).toBe(false);
  });

  it('người mới (chưa có sở thích) → bài đang thịnh hành (nhiều tương tác) lên trước bài ít tương tác cùng độ mới', async () => {
    const author = await signUp(app);
    const fans = await Promise.all([signUp(app), signUp(app), signUp(app)]);
    const viewer = await signUp(app);
    const quiet = await post(author, 'Bài ít người quan tâm');
    const hot = await post(author, 'Bài được nhiều người quan tâm');
    for (const f of fans) {
      await api(f).post(`/api/posts/${hot.id}/react`).send({ type: 'love' });
      await api(f).post('/api/comments').send({ postId: hot.id, content: 'Hay quá' });
    }
    const ids = (await feed(viewer)).map((p) => p.id);
    expect(ids.indexOf(hot.id)).toBeLessThan(ids.indexOf(quiet.id));
  });
});
