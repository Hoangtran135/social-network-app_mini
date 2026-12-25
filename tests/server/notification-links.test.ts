import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, createPost, TestUser } from './helpers';

// Thông báo mang đủ thông tin để mở ĐÚNG nơi: commentId (bình luận), focus (mục trong tab Quản trị của nhóm).

let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

const api = (u: TestUser) => as(app, u);
type N = { content: string; type: string; targetType?: string; targetId?: string; commentId?: string; focus?: string };
const notifs = async (u: TestUser) => (await api(u).get('/api/notifications')).body.notifications as N[];

describe('Thông báo bình luận có commentId', () => {
  it('bình luận bài của người khác → chủ bài nhận thông báo kèm id bình luận đó; người được gắn thẻ cũng vậy', async () => {
    const owner = await signUp(app);
    const author = await signUp(app);
    const tagged = await signUp(app);
    const post = await createPost(app, owner);
    const created = await api(author).post('/api/comments').send({ postId: post.id, content: 'Xin chào', taggedUserIds: [tagged.id] });
    const commentId = created.body.comment.id;
    expect((await notifs(owner)).find((n) => n.type === 'comment')).toMatchObject({ targetType: 'post', targetId: post.id, commentId });
    expect((await notifs(tagged)).find((n) => /gắn thẻ bạn trong một bình luận/.test(n.content))).toMatchObject({ targetId: post.id, commentId });
  });

  it('thông báo khác (thích bài, xoá bình luận) không có commentId', async () => {
    const owner = await signUp(app);
    const other = await signUp(app);
    const post = await createPost(app, owner);
    await api(other).post(`/api/posts/${post.id}/react`).send({ type: 'like' });
    const n = (await notifs(owner)).find((x) => x.type === 'like');
    expect(n?.commentId).toBeUndefined();
    expect(n?.focus).toBeUndefined();
  });

  it('thông báo thả cảm xúc ghi tên cảm xúc bằng tiếng Việt, không lộ mã như "(wow)"', async () => {
    const cases = [
      ['like', '👍 Thích'],
      ['love', '❤️ Yêu thích'],
      ['haha', '😄 Haha'],
      ['wow', '😮 Wow'],
      ['sad', '😢 Buồn'],
      ['angry', '😡 Phẫn nộ'],
    ];
    for (const [type, name] of cases) {
      const owner = await signUp(app);
      const other = await signUp(app);
      const post = await createPost(app, owner);
      await api(other).post(`/api/posts/${post.id}/react`).send({ type });
      const n = (await notifs(owner)).find((x) => x.type === 'like');
      expect(n?.content, type).toBe(`đã thả cảm xúc ${name} về bài viết của bạn`);
    }
  });
});

describe('Thông báo nhóm có focus (mục cần cuộn tới trong tab Quản trị)', () => {
  const setup = async () => {
    const owner = await signUp(app);
    const admin = await signUp(app);
    const member = await signUp(app);
    const group = (await api(owner).post('/api/groups').send({ name: 'Nhóm thử', postApproval: true })).body.group;
    for (const u of [admin, member]) {
      await api(u).post(`/api/groups/${group.id}/join`).send({});
      await api(owner).post(`/api/groups/${group.id}/members/${u.id}/approve`);
    }
    await api(owner).patch(`/api/groups/${group.id}/members/${admin.id}`).send({ role: 'admin' });
    return { owner, admin, member, group };
  };

  it('xin tham gia → chủ nhóm + quản trị viên nhận thông báo focus = join-requests', async () => {
    const { owner, admin, group } = await setup();
    const stranger = await signUp(app);
    await api(stranger).post(`/api/groups/${group.id}/join`).send({});
    for (const u of [owner, admin]) expect((await notifs(u)).find((n) => /xin tham gia/.test(n.content) && n.targetId === group.id)).toMatchObject({ targetType: 'group', focus: 'join-requests' });
  });

  it('bài chờ duyệt → focus = pending-posts; báo cáo bài → focus = reports; sửa bài đã duyệt phải duyệt lại → pending-posts', async () => {
    const { owner, member, group } = await setup();
    const pending = await api(member).post(`/api/groups/${group.id}/posts`).send({ content: 'Chờ duyệt' });
    expect((await notifs(owner)).find((n) => /đang chờ duyệt/.test(n.content))).toMatchObject({ focus: 'pending-posts' });

    await api(owner).post(`/api/groups/${group.id}/posts/${pending.body.post.id}/approve`);
    const reporter = await signUp(app);
    await api(reporter).post(`/api/groups/${group.id}/join`).send({});
    await api(owner).post(`/api/groups/${group.id}/members/${reporter.id}/approve`);
    await api(reporter).post(`/api/groups/${group.id}/posts/${pending.body.post.id}/report`).send({ reason: 'spam' });
    expect((await notifs(owner)).find((n) => /báo cáo một bài viết/.test(n.content))).toMatchObject({ focus: 'reports' });

    await api(member).patch(`/api/posts/${pending.body.post.id}`).send({ content: 'Sửa lại nội dung' });
    expect((await notifs(owner)).filter((n) => /sửa một bài viết đã duyệt/.test(n.content))[0]).toMatchObject({ focus: 'pending-posts' });
  });

  it('thông báo gửi cho thành viên (được duyệt, bị từ chối...) không có focus', async () => {
    const { owner, group } = await setup();
    const joiner = await signUp(app);
    await api(joiner).post(`/api/groups/${group.id}/join`).send({});
    await api(owner).post(`/api/groups/${group.id}/members/${joiner.id}/approve`);
    const n = (await notifs(joiner)).find((x) => /chấp nhận yêu cầu tham gia/.test(x.content));
    expect(n).toMatchObject({ targetType: 'group', targetId: group.id });
    expect(n?.focus).toBeUndefined();
  });
});
