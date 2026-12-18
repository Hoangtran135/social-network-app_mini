import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, befriend, createPost, TestUser } from './helpers';
import { canManagePost } from '../../server/rules/postManagers';

// "Người quản lý bài" (server/rules/postManagers.ts): tác giả, chủ tường, quản trị viên nhóm (bài nhóm), quản trị viên trang (bài trang).
// Người quản lý được xoá bình luận của người khác và ghim bình luận; chủ tường còn xoá được bài bạn bè đăng lên tường mình.

let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

const api = (u: TestUser) => as(app, u);
const comment = async (user: TestUser, postId: string) => (await api(user).post('/api/comments').send({ postId, content: 'bình luận' })).body.comment as { id: string };
const pin = (user: TestUser, postId: string, commentId: string) => api(user).post(`/api/posts/${postId}/pin-comment`).send({ commentId });
const removeComment = (user: TestUser, commentId: string) => api(user).delete(`/api/comments/${commentId}`);

/** Bạn bè `author` đăng một bài lên tường của `wallOwner`. */
async function wallPost(author: TestUser, wallOwner: TestUser) {
  await befriend(app, author, wallOwner);
  return createPost(app, author, { wallOwnerId: wallOwner.id });
}

/** Nhóm có chủ nhóm, một quản trị viên và một thành viên thường; thành viên đăng một bài. */
async function groupWithPost() {
  const [owner, admin, member] = [await signUp(app), await signUp(app), await signUp(app)];
  const group = (await api(owner).post('/api/groups').send({ name: 'Nhóm thử' })).body.group;
  for (const user of [admin, member]) {
    await api(user).post(`/api/groups/${group.id}/join`).send({ answers: [] });
    await api(owner).post(`/api/groups/${group.id}/members/${user.id}/approve`);
  }
  await api(owner).patch(`/api/groups/${group.id}/members/${admin.id}`).send({ role: 'admin' });
  const post = (await api(member).post(`/api/groups/${group.id}/posts`).send({ content: 'Bài trong nhóm' })).body.post;
  return { owner, admin, member, post };
}

/** Trang có chủ trang và một quản trị viên; chủ trang đăng một bài với tư cách trang. */
async function pageWithPost() {
  const [owner, admin, follower] = [await signUp(app), await signUp(app), await signUp(app)];
  const page = (await api(owner).post('/api/pages').send({ name: 'Trang thử' })).body.page;
  await api(owner).post(`/api/pages/${page.id}/admins`).send({ userId: admin.id });
  const post = (await api(owner).post(`/api/pages/${page.id}/posts`).send({ content: 'Bài của trang' })).body.post;
  return { owner, admin, follower, post };
}

describe('Chủ tường', () => {
  it('xoá và ghim được bình luận trong bài bạn bè đăng lên tường mình', async () => {
    const [author, wallOwner, guest] = [await signUp(app), await signUp(app), await signUp(app)];
    const post = await wallPost(author, wallOwner);
    await befriend(app, guest, author);
    const c1 = await comment(guest, post.id);
    const c2 = await comment(guest, post.id);

    expect((await pin(wallOwner, post.id, c1.id)).body.post.pinnedCommentId).toBe(c1.id);
    expect((await removeComment(wallOwner, c2.id)).status).toBe(200);
  });

  it('xoá được bài bạn bè đăng lên tường mình; người thứ ba thì không', async () => {
    const [author, wallOwner, stranger] = [await signUp(app), await signUp(app), await signUp(app)];
    const post = await wallPost(author, wallOwner);

    expect((await api(stranger).delete(`/api/posts/${post.id}`)).status).toBe(403);
    expect((await api(wallOwner).delete(`/api/posts/${post.id}`)).status).toBe(200);
    expect((await api(author).get(`/api/posts/${post.id}`)).status).toBe(404);
  });

  it('người viết bình luận bị xoá nhận thông báo', async () => {
    const [author, wallOwner] = [await signUp(app), await signUp(app)];
    const post = await wallPost(author, wallOwner);
    const c = await comment(author, post.id);
    await removeComment(wallOwner, c.id);

    const notifications = (await api(author).get('/api/notifications')).body.notifications as { content: string }[];
    expect(notifications.some((n) => n.content === 'đã xoá bình luận của bạn trong một bài viết.')).toBe(true);
  });
});

describe('Quản trị viên nhóm', () => {
  it('xoá và ghim được bình luận trong bài của thành viên', async () => {
    const { admin, member, post } = await groupWithPost();
    const c1 = await comment(member, post.id);
    const c2 = await comment(member, post.id);

    expect((await pin(admin, post.id, c1.id)).status).toBe(200);
    expect((await removeComment(admin, c2.id)).status).toBe(200);
  });

  it('thành viên thường không ghim / xoá được bình luận trong bài người khác', async () => {
    const { owner, member, post } = await groupWithPost();
    const ownPost = (await api(owner).post(`/api/groups/${post.groupId}/posts`).send({ content: 'Bài của chủ nhóm' })).body.post;
    const c = await comment(owner, ownPost.id);

    expect((await pin(member, ownPost.id, c.id)).status).toBe(403);
    expect((await removeComment(member, c.id)).status).toBe(403);
  });
});

describe('Quản trị viên trang', () => {
  it('quản trị viên (không phải người đăng) xoá và ghim được bình luận trong bài của trang', async () => {
    const { admin, follower, post } = await pageWithPost();
    const c1 = await comment(follower, post.id);
    const c2 = await comment(follower, post.id);

    expect((await pin(admin, post.id, c1.id)).status).toBe(200);
    expect((await removeComment(admin, c2.id)).status).toBe(200);
  });

  it('người theo dõi bình thường thì không', async () => {
    const { owner, follower, post } = await pageWithPost();
    const c = await comment(owner, post.id);

    expect((await pin(follower, post.id, c.id)).status).toBe(403);
    expect((await removeComment(follower, c.id)).status).toBe(403);
  });
});

describe('canManagePost', () => {
  it('bài trang mà trang đã bị xoá → không ai ngoài tác giả quản lý được', async () => {
    const someone = await signUp(app);
    const post = { author: '64b0f0f0f0f0f0f0f0f0f0f1', page: '64b0f0f0f0f0f0f0f0f0f0f0' };
    expect(await canManagePost(post, someone.id)).toBe(false);
  });

  it('bài thường: chỉ tác giả', async () => {
    const [author, other] = [await signUp(app), await signUp(app)];
    const post = { author: author.id };
    expect(await canManagePost(post, author.id)).toBe(true);
    expect(await canManagePost(post, other.id)).toBe(false);
  });
});
