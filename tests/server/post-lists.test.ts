import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { PostModel } from '../../server/models/Post';
import { as, befriend, bogusId, buildApp, connectTestDb, createPost, disconnectTestDb, signUp, TestUser } from './helpers';

// Test các API trả danh sách bài viết theo trang:
//   GET /api/users/:id/posts (trang cá nhân), GET /api/posts/saved (bài đã lưu), GET /api/posts?before= (cuộn bảng tin).

let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

type PostJson = { id: string; content: string; createdAt: string; isSaved: boolean };
const contents = (posts: PostJson[]) => posts.map((p) => p.content);
const profileOf = (viewer: TestUser, owner: TestUser, query = '') => as(app, viewer).get(`/api/users/${owner.id}/posts${query}`);

describe('GET /api/users/:id/posts', () => {
  it('gồm bài họ đăng và bài đăng lên tường họ, mới nhất trước, bài ghim đứng đầu; kèm tổng số', async () => {
    const [me, owner] = [await signUp(app), await signUp(app)];
    await befriend(app, me, owner);
    const first = await createPost(app, owner, { content: 'bài 1' });
    await createPost(app, owner, { content: 'bài 2' });
    await createPost(app, me, { content: 'lên tường', wallOwnerId: owner.id });
    await createPost(app, me, { content: 'bài của tôi' });
    await as(app, owner).post(`/api/posts/${first.id}/pin`);
    const { posts, total } = (await profileOf(me, owner)).body;
    expect(contents(posts)).toEqual(['bài 1', 'lên tường', 'bài 2']);
    expect(total).toBe(3);
  });

  it('không có bài nhóm, bài của Trang, reel và bài mình đã ẩn', async () => {
    const [me, owner] = [await signUp(app), await signUp(app)];
    await createPost(app, owner, { content: 'bài thường' });
    const hidden = await createPost(app, owner, { content: 'đã ẩn' });
    await as(app, me).post(`/api/posts/${hidden.id}/hide`);
    const page = (await as(app, owner).post('/api/pages').send({ name: 'Trang' })).body.page;
    await as(app, owner).post(`/api/pages/${page.id}/posts`).send({ content: 'bài trang' });
    const group = (await as(app, owner).post('/api/groups').send({ name: 'Nhóm' })).body.group;
    await as(app, owner).post(`/api/groups/${group.id}/posts`).send({ content: 'bài nhóm' });
    await PostModel.create({ author: owner.id, content: 'reel', kind: 'reel', privacy: 'public' });
    expect(contents((await profileOf(me, owner)).body.posts)).toEqual(['bài thường']);
    expect(contents((await profileOf(owner, owner)).body.posts)).toEqual(['đã ẩn', 'bài thường']); // người khác ẩn thì không ảnh hưởng chủ bài
  });

  it('tôn trọng quyền riêng tư: người lạ chỉ thấy bài công khai, bạn bè thấy thêm bài "bạn bè", chủ thấy tất cả', async () => {
    const [stranger, friend, owner] = [await signUp(app), await signUp(app), await signUp(app)];
    await befriend(app, friend, owner);
    for (const privacy of ['public', 'friends', 'only_me']) await createPost(app, owner, { content: privacy, privacy });
    const seenBy = async (viewer: TestUser) => contents((await profileOf(viewer, owner)).body.posts);
    expect(await seenBy(stranger)).toEqual(['public']);
    expect(await seenBy(friend)).toEqual(['friends', 'public']);
    expect(await seenBy(owner)).toEqual(['only_me', 'friends', 'public']);
  });

  it('chia trang bằng limit + skip; total luôn là tổng số', async () => {
    const owner = await signUp(app);
    for (const n of [1, 2, 3]) await createPost(app, owner, { content: `bài ${n}` });
    const page1 = (await profileOf(owner, owner, '?limit=2')).body;
    const page2 = (await profileOf(owner, owner, '?limit=2&skip=2')).body;
    expect([contents(page1.posts), contents(page2.posts)]).toEqual([['bài 3', 'bài 2'], ['bài 1']]);
    expect([page1.total, page2.total]).toEqual([3, 3]);
  });

  it('người không tồn tại hoặc có quan hệ chặn → 404', async () => {
    const [me, owner] = [await signUp(app), await signUp(app)];
    expect((await as(app, me).get(`/api/users/${bogusId}/posts`)).status).toBe(404);
    await as(app, owner).post(`/api/users/${me.id}/block`);
    expect((await profileOf(me, owner)).status).toBe(404);
    expect((await profileOf(owner, me)).status).toBe(404);
  });
});

describe('GET /api/posts/saved', () => {
  const saved = async (user: TestUser, query = '') => (await as(app, user).get(`/api/posts/saved${query}`)).body as { posts: PostJson[]; total: number };

  it('chỉ có bài MÌNH đã lưu, mới nhất trước, chia trang được', async () => {
    const [me, other] = [await signUp(app), await signUp(app)];
    const posts = [];
    for (const n of [1, 2, 3, 4]) posts.push(await createPost(app, other, { content: `bài ${n}` }));
    for (const post of [posts[2], posts[0], posts[1]]) await as(app, me).post(`/api/posts/${post.id}/save`);
    await as(app, other).post(`/api/posts/${posts[3].id}/save`);
    const all = await saved(me);
    expect(contents(all.posts)).toEqual(['bài 3', 'bài 2', 'bài 1']);
    expect(all.posts.every((p) => p.isSaved)).toBe(true);
    const page2 = await saved(me, '?limit=2&skip=2');
    expect([contents(page2.posts), page2.total]).toEqual([['bài 1'], 3]);
  });

  it('bỏ lưu, chủ bài đổi thành riêng tư, hoặc chặn chủ bài → bài biến mất khỏi danh sách', async () => {
    const [me, a, b] = [await signUp(app), await signUp(app), await signUp(app)];
    const [unsaved, locked, blocked, kept] = [await createPost(app, a), await createPost(app, a), await createPost(app, b), await createPost(app, a, { content: 'còn lại' })];
    for (const post of [unsaved, locked, blocked, kept]) await as(app, me).post(`/api/posts/${post.id}/save`);
    await as(app, me).post(`/api/posts/${unsaved.id}/save`);
    await as(app, a).patch(`/api/posts/${locked.id}`).send({ content: 'x', privacy: 'only_me' });
    await as(app, me).post(`/api/users/${b.id}/block`);
    const list = await saved(me);
    expect([contents(list.posts), list.total]).toEqual([['còn lại'], 1]);
  });

  it('chưa lưu bài nào → danh sách rỗng', async () => {
    expect(await saved(await signUp(app))).toEqual({ posts: [], total: 0 });
  });
});

describe('GET /api/posts?before=', () => {
  it('có bài mới đăng giữa hai lần tải: trang kế không bị trùng hay sót bài', async () => {
    const me = await signUp(app);
    const load = async (query: string) => (await as(app, me).get(`/api/posts?limit=2${query}`)).body.posts as PostJson[];
    for (const n of [1, 2, 3, 4]) await createPost(app, me, { content: `bài ${n}`, privacy: 'only_me' });
    const page1 = await load('');
    await createPost(app, me, { content: 'vừa đăng', privacy: 'only_me' });
    const page2 = await load(`&before=${page1[1].createdAt}`);
    expect([contents(page1), contents(page2)]).toEqual([['bài 4', 'bài 3'], ['bài 2', 'bài 1']]);
  });

  it.each(['', '&before=', '&before=hôm-qua', '&before=undefined'])('mốc thời gian không hợp lệ (%j) → bỏ qua, trả trang đầu', async (query) => {
    const me = await signUp(app);
    await createPost(app, me, { content: 'bài' });
    expect(contents((await as(app, me).get(`/api/posts?limit=1${query}`)).body.posts)).toEqual(['bài']);
  });
});
