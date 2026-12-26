import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { StoryModel } from '../../server/models/Story';
import { findVisibleStories } from '../../server/routes/stories/findStories';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, befriend, TestUser } from './helpers';

// Test cách nạp story: không nạp người xem của story người khác, và có giới hạn số story (tránh hết RAM khi có hàng nghìn story).

const HOUR = 3_600_000;
let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

function storyOf(user: TestUser, data: Record<string, unknown> = {}) {
  return { user: user.id, type: 'text', textContent: 'Xin chào', expiresAt: new Date(Date.now() + 24 * HOUR), ...data };
}

interface StoryJson {
  id: string;
  viewers: { userId: string; userName: string }[];
  reactions: { userId: string; emoji: string }[];
}

async function getStories(viewer: TestUser): Promise<StoryJson[]> {
  const firstPage = (await as(app, viewer).get('/api/stories?limit=100')).body;
  const nextPage = (await as(app, viewer).get('/api/stories?limit=100&skip=100')).body;
  return [...firstPage.stories, ...nextPage.stories];
}

describe('Nạp story', () => {
  it('story người khác chỉ kèm lượt xem và cảm xúc của mình; story của mình kèm đủ người xem', async () => {
    const [owner, me, other] = [await signUp(app), await signUp(app), await signUp(app)];
    const viewers = [{ user: me.id }, { user: other.id }];
    const reactions = [{ user: other.id, emoji: '😂' }, { user: me.id, emoji: '❤️' }];
    const story = await StoryModel.create(storyOf(owner, { viewers, reactions }));

    const [loaded] = (await findVisibleStories(me.id)).filter((s) => s.id === story.id);
    expect(loaded.viewers).toHaveLength(1); // người xem khác không hề được nạp từ cơ sở dữ liệu

    const seenByMe = (await getStories(me)).find((s) => s.id === story.id)!;
    expect(seenByMe.viewers).toMatchObject([{ userId: me.id }]);
    expect(seenByMe.reactions).toMatchObject([{ userId: me.id, emoji: '❤️' }]);

    const seenByOwner = (await getStories(owner)).find((s) => s.id === story.id)!;
    expect(seenByOwner.viewers.map((v) => v.userId).sort()).toEqual([me.id, other.id].sort());
    expect(seenByOwner.viewers.every((v) => v.userName)).toBe(true);
  });

  it('trả từng trang 20 story, hasMore cho biết còn nữa hay không', async () => {
    const [me, owner] = [await signUp(app), await signUp(app)];
    await StoryModel.deleteMany({});
    await StoryModel.insertMany(Array.from({ length: 25 }, () => storyOf(owner)));
    const first = (await as(app, me).get('/api/stories')).body;
    const second = (await as(app, me).get('/api/stories?skip=20')).body;
    expect([first.stories.length, first.hasMore]).toEqual([20, true]);
    expect([second.stories.length, second.hasMore]).toEqual([5, false]);
    const ids = [...first.stories, ...second.stories].map((s: StoryJson) => s.id);
    expect(new Set(ids).size).toBe(25); // hai trang không trùng nhau
  });

  it('có rất nhiều story công khai: chỉ lấy 100 story mới nhất của người lạ, nhưng story của bạn bè và người đang theo dõi vẫn có', async () => {
    const [me, friend, followed, stranger] = [await signUp(app), await signUp(app), await signUp(app), await signUp(app)];
    await befriend(app, me, friend);
    await as(app, me).post(`/api/users/${followed.id}/follow`);
    await StoryModel.deleteMany({});
    const old = { createdAt: new Date(Date.now() - 10 * HOUR) };
    const fromFriend = await StoryModel.create(storyOf(friend, { ...old, privacy: 'friends' }));
    const fromFollowed = await StoryModel.create(storyOf(followed, old));
    const hidden = await StoryModel.create(storyOf(followed, { ...old, privacy: 'friends' }));
    await StoryModel.insertMany(Array.from({ length: 130 }, () => storyOf(stranger)));

    const ids = (await getStories(me)).map((s) => s.id);
    expect(ids).toHaveLength(102);
    expect(ids).toContain(fromFriend.id);
    expect(ids).toContain(fromFollowed.id);
    expect(ids).not.toContain(hidden.id); // chỉ theo dõi thì không thấy story "bạn bè"
  });
});
