import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, createPost, bogusId, TestUser } from './helpers';

// Ghim bình luận: chủ bài ghim một bình luận gốc lên đầu; gửi lại lần nữa là bỏ ghim; bình luận bị xoá thì tự bỏ ghim.

let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

const comment = async (user: TestUser, postId: string, data: Record<string, unknown> = {}) =>
  (await as(app, user).post('/api/comments').send({ postId, content: 'bình luận', ...data })).body.comment as { id: string };
const pin = (user: TestUser, postId: string, commentId: string) => as(app, user).post(`/api/posts/${postId}/pin-comment`).send({ commentId });
const pinnedIdOf = async (viewer: TestUser, postId: string) => (await as(app, viewer).get(`/api/posts/${postId}`)).body.post.pinnedCommentId;

describe('Ghim bình luận', () => {
  it('chủ bài ghim → bài có pinnedCommentId; ghim lại đúng bình luận đó → bỏ ghim', async () => {
    const owner = await signUp(app);
    const guest = await signUp(app);
    const post = await createPost(app, owner);
    const c = await comment(guest, post.id);

    const res = await pin(owner, post.id, c.id);
    expect(res.status).toBe(200);
    expect(res.body.post.pinnedCommentId).toBe(c.id);
    expect(await pinnedIdOf(guest, post.id)).toBe(c.id); // người khác cũng thấy

    const again = await pin(owner, post.id, c.id);
    expect(again.body.post.pinnedCommentId).toBeUndefined();
  });

  it('ghim bình luận khác → thay bình luận đang ghim (mỗi bài chỉ ghim 1)', async () => {
    const owner = await signUp(app);
    const post = await createPost(app, owner);
    const first = await comment(owner, post.id);
    const second = await comment(owner, post.id);
    await pin(owner, post.id, first.id);
    expect((await pin(owner, post.id, second.id)).body.post.pinnedCommentId).toBe(second.id);
  });

  it('không phải chủ bài → 403', async () => {
    const owner = await signUp(app);
    const guest = await signUp(app);
    const post = await createPost(app, owner);
    const c = await comment(guest, post.id);
    expect((await pin(guest, post.id, c.id)).status).toBe(403);
    expect(await pinnedIdOf(owner, post.id)).toBeUndefined();
  });

  it('bài không tồn tại, bình luận không tồn tại hoặc thuộc bài khác → 404; id sai định dạng → 400', async () => {
    const owner = await signUp(app);
    const post = await createPost(app, owner);
    const otherPost = await createPost(app, owner);
    const elsewhere = await comment(owner, otherPost.id);
    expect((await pin(owner, bogusId, elsewhere.id)).status).toBe(404);
    expect((await pin(owner, post.id, bogusId)).status).toBe(404);
    expect((await pin(owner, post.id, elsewhere.id)).status).toBe(404);
    expect((await pin(owner, post.id, 'abc')).status).toBe(400);
  });

  it('câu trả lời (bình luận con) không ghim được → 400', async () => {
    const owner = await signUp(app);
    const post = await createPost(app, owner);
    const parent = await comment(owner, post.id);
    const reply = await comment(owner, post.id, { parentId: parent.id });
    const res = await pin(owner, post.id, reply.id);
    expect(res.status).toBe(400);
    expect(res.body.error).toContain('bình luận gốc');
  });

  it('xoá bình luận đang ghim → bài tự bỏ ghim; xoá bình luận khác thì giữ nguyên ghim', async () => {
    const owner = await signUp(app);
    const post = await createPost(app, owner);
    const pinned = await comment(owner, post.id);
    const other = await comment(owner, post.id);
    await pin(owner, post.id, pinned.id);

    await as(app, owner).delete(`/api/comments/${other.id}`);
    expect(await pinnedIdOf(owner, post.id)).toBe(pinned.id);

    await as(app, owner).delete(`/api/comments/${pinned.id}`);
    expect(await pinnedIdOf(owner, post.id)).toBeUndefined();
  });
});
