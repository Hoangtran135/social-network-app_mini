import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, befriend, createPost, TestUser } from './helpers';
import { CLOSE_FRIEND_POINTS, closenessLevel, getCloseness } from '../../server/recommend/closeness';
import { sortStories } from '../../server/routes/stories/sortStories';

// Độ thân thiết (server/recommend/closeness.ts) và những nơi dùng nó: thứ tự story, danh sách bạn bè, bảng tin "Dành cho bạn", Reels.

let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

const DAY = 24 * 3_600_000;
const api = (u: TestUser) => as(app, u);
const react = (u: TestUser, postId: string) => api(u).post(`/api/posts/${postId}/react`).send({ type: 'like' });
const commentOn = (u: TestUser, postId: string) => api(u).post('/api/comments').send({ postId, content: 'hay quá' });
const sendMessages = async (from: TestUser, to: TestUser, count: number) => {
  const chat = (await api(from).post('/api/messages/conversations').send({ participantId: to.id })).body.conversation;
  for (let i = 0; i < count; i++) await api(from).post(`/api/messages/conversations/${chat.id}/messages`).send({ content: `tin ${i}` });
};

describe('getCloseness: cách tính điểm', () => {
  it('mình thả cảm xúc +1, mình bình luận +2, họ thả cảm xúc +0,5, họ bình luận +1', async () => {
    const me = await signUp(app);
    const a = await signUp(app);
    const b = await signUp(app);
    const c = await signUp(app);
    const d = await signUp(app);
    await react(me, (await createPost(app, a)).id);
    await commentOn(me, (await createPost(app, b)).id);
    const myPost = await createPost(app, me);
    await react(c, myPost.id);
    await commentOn(d, myPost.id);
    await commentOn(me, myPost.id); // tự bình luận bài mình: không tính cho ai

    const scores = await getCloseness(me.id);
    expect(scores.get(a.id)).toBe(1);
    expect(scores.get(b.id)).toBe(2);
    expect(scores.get(c.id)).toBe(0.5);
    expect(scores.get(d.id)).toBe(1);
    expect(scores.has(me.id)).toBe(false);
  });

  it('tin nhắn riêng: +0,2 mỗi tin mình gửi, tối đa 4 điểm; tin họ gửi không tính cho mình', async () => {
    const me = await signUp(app);
    const few = await signUp(app);
    const many = await signUp(app);
    await sendMessages(me, few, 3);
    await sendMessages(me, many, 25);
    await sendMessages(few, me, 5);

    const scores = await getCloseness(me.id);
    expect(scores.get(few.id)).toBeCloseTo(0.6);
    expect(scores.get(many.id)).toBe(4);
  });

  it('chỉ tính tương tác trong 30 ngày gần đây', async () => {
    const me = await signUp(app);
    const a = await signUp(app);
    await commentOn(me, (await createPost(app, a)).id);
    await sendMessages(me, a, 2);
    expect((await getCloseness(me.id)).get(a.id)).toBeCloseTo(2.4);
    const in31Days = Date.now() + 31 * DAY;
    expect((await getCloseness(me.id, in31Days)).size).toBe(0);
  });

  it('closenessLevel: quy về 0..1, đủ CLOSE_FRIEND_POINTS điểm trở lên = 1', () => {
    const scores = new Map([['a', CLOSE_FRIEND_POINTS / 2], ['b', CLOSE_FRIEND_POINTS * 3]]);
    expect(closenessLevel(scores, 'a')).toBe(0.5);
    expect(closenessLevel(scores, 'b')).toBe(1);
    expect(closenessLevel(scores, 'người lạ')).toBe(0);
  });
});

describe('Thứ tự story', () => {
  /** Story giả: chỉ cần người đăng, thời điểm và danh sách người đã xem. */
  const story = (id: string, ownerId: string, minutesAgo: number, viewerIds: string[] = []) => ({
    id,
    user: { _id: ownerId },
    createdAt: new Date(Date.now() - minutesAgo * 60_000),
    viewers: viewerIds.map((v) => ({ user: { _id: v } })),
  });
  const order = (list: { id: string }[]) => list.map((s) => s.id);

  it('của mình trước → người còn story chưa xem → thân thiết hơn → đăng gần đây hơn', () => {
    const stories = [
      story('lạ-mới', 'stranger', 1),
      story('đã-xem', 'seen', 2, ['me']),
      story('thân', 'close', 30),
      story('của-tôi', 'me', 50),
      story('lạ-cũ', 'stranger2', 40),
    ];
    const closeness = new Map([['close', 8], ['seen', 20]]);
    expect(order(sortStories(stories, 'me', closeness))).toEqual(['của-tôi', 'thân', 'lạ-mới', 'lạ-cũ', 'đã-xem']);
  });

  it('story của cùng một người đứng liền nhau, mới trước; người có ít nhất một story chưa xem vẫn được ưu tiên', () => {
    const stories = [story('b1', 'B', 5), story('a1', 'A', 10, ['me']), story('a2', 'A', 60), story('b2', 'B', 20, ['me'])];
    expect(order(sortStories(stories, 'me', new Map([['A', 5]])))).toEqual(['a1', 'a2', 'b1', 'b2']);
  });

  it('hoà hoàn toàn → xếp cố định theo id người đăng (không nhảy lung tung)', () => {
    const y = story('y', 'Y', 10);
    const x = story('x', 'X', 10);
    x.createdAt = y.createdAt;
    // Đưa vào theo thứ tự nào thì kết quả cũng như nhau
    expect(order(sortStories([y, x], 'me', new Map()))).toEqual(['x', 'y']);
    expect(order(sortStories([x, y], 'me', new Map()))).toEqual(['x', 'y']);
  });

  it('API /api/stories trả story theo thứ tự ưu tiên', async () => {
    const me = await signUp(app);
    const close = await signUp(app);
    const other = await signUp(app);
    await befriend(app, me, close);
    await befriend(app, me, other);
    await api(close).post('/api/stories').send({ type: 'text', textContent: 'story của bạn thân' });
    await api(other).post('/api/stories').send({ type: 'text', textContent: 'story mới hơn' });
    await commentOn(me, (await createPost(app, close)).id); // mình hay tương tác với "close"

    const texts = (await api(me).get('/api/stories')).body.stories.map((s: { textContent: string }) => s.textContent);
    expect(texts.indexOf('story của bạn thân')).toBeLessThan(texts.indexOf('story mới hơn'));
  });
});

describe('Danh sách bạn bè', () => {
  it('bạn hay tương tác đứng trước', async () => {
    const me = await signUp(app);
    const quiet = await signUp(app);
    const close = await signUp(app);
    await befriend(app, me, quiet);
    await befriend(app, me, close);
    await sendMessages(me, close, 5);

    const ids = (await api(me).get('/api/friends')).body.friends.map((f: { id: string }) => f.id);
    expect(ids).toEqual([close.id, quiet.id]);
  });
});

describe('Bảng tin "Dành cho bạn"', () => {
  it('bài của bạn thân xếp trên bài tương tự của bạn ít tương tác, kèm lý do "Bạn hay tương tác với người đăng"', async () => {
    const me = await signUp(app);
    const close = await signUp(app);
    const quiet = await signUp(app);
    await befriend(app, me, close);
    await befriend(app, me, quiet);
    // Tương tác nhiều với "close" (qua tin nhắn, để không đụng tới hai bài đem ra so sánh)
    await sendMessages(me, close, 25);
    for (let i = 0; i < 3; i++) await commentOn(me, (await createPost(app, close, { content: `bài cũ ${i}` })).id);
    // Bài của bạn thân đăng TRƯỚC (cũ hơn một chút) → muốn đứng trên thì phải nhờ độ thân thiết
    const closePost = await createPost(app, close, { content: 'Hôm nay trời đẹp' });
    const quietPost = await createPost(app, quiet, { content: 'Hôm nay trời đẹp' });

    const feed = (await api(me).get('/api/posts/recommended')).body.posts as { id: string; why: string[] }[];
    const ids = feed.map((p) => p.id);
    expect(ids.indexOf(closePost.id)).toBeLessThan(ids.indexOf(quietPost.id));
    expect(feed.find((p) => p.id === closePost.id)!.why).toContain('Bạn hay tương tác với người đăng');
    expect(feed.find((p) => p.id === quietPost.id)!.why).not.toContain('Bạn hay tương tác với người đăng');
  });
});

describe('Reels', () => {
  it('reel hợp sở thích xếp trên reel khác chủ đề (cùng người đăng, cùng điều kiện)', async () => {
    const me = await signUp(app);
    const author = await signUp(app);
    await api(me).patch('/api/users/me').send({ interests: ['the-thao'] });
    // Reel hợp sở thích đăng TRƯỚC → muốn đứng trên thì phải nhờ điểm sở thích
    const onTopic = (await api(author).post('/api/reels').send({ video: '/uploads/b.mp4', caption: 'Buổi chạy bộ sáng nay' })).body.reel;
    const offTopic = (await api(author).post('/api/reels').send({ video: '/uploads/a.mp4', caption: 'Xem phim cuối tuần' })).body.reel;
    const ids = (await api(me).get('/api/reels?limit=50')).body.reels.map((r: { id: string }) => r.id);
    expect(ids.indexOf(onTopic.id)).toBeLessThan(ids.indexOf(offTopic.id));
  });

  it('reel của bạn thân xếp trên reel của bạn ít tương tác', async () => {
    const me = await signUp(app);
    const close = await signUp(app);
    const quiet = await signUp(app);
    await befriend(app, me, close);
    await befriend(app, me, quiet);
    await sendMessages(me, close, 25);
    const closeReel = (await api(close).post('/api/reels').send({ video: '/uploads/c.mp4', caption: 'Một ngày' })).body.reel;
    const quietReel = (await api(quiet).post('/api/reels').send({ video: '/uploads/d.mp4', caption: 'Một ngày' })).body.reel;
    const ids = (await api(me).get('/api/reels?limit=50')).body.reels.map((r: { id: string }) => r.id);
    expect(ids.indexOf(closeReel.id)).toBeLessThan(ids.indexOf(quietReel.id));
  });
});
