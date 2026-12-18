import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { UserModel } from '../../server/models/User';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, befriend, TestUser } from './helpers';

// MA TRẬN QUYỀN TRÊN BÀI VIẾT CÁ NHÂN: (bài thường | bài bạn bè đăng lên tường) × vai trò × thao tác.
// Luật chính (xem thư mục server/routes/posts/, server/routes/comments.ts, server/rules/postManagers.ts):
//   - Chỉ TÁC GIẢ sửa bài, ghim bài, tắt / bật bình luận.
//   - Xoá bài: tác giả, hoặc CHỦ TƯỜNG nếu bài được bạn bè đăng lên tường của họ.
//   - "Người quản lý bài" (tác giả, chủ tường) được ghim và xoá bình luận của người khác.
//   - Chỉ người viết bình luận mới sửa được bình luận đó (cả tác giả bài cũng không).
//   - Bài công khai: ai cũng xem, thả cảm xúc, bình luận, lưu, chia sẻ, bình chọn được.
//   - Quản trị viên hệ thống không có đặc quyền ở đây (gỡ nội dung phải qua trang quản trị).

const ROLES = ['author', 'wall-owner', 'friend', 'stranger', 'commenter', 'site-admin'] as const;
type Role = (typeof ROLES)[number];
type Kind = 'personal' | 'wall';
type Expected = Partial<Record<Role, number>>;

const ROLE_LABEL: Record<Role, string> = {
  author: 'tác giả',
  'wall-owner': 'chủ tường',
  friend: 'bạn của tác giả',
  stranger: 'người lạ',
  commenter: 'người viết bình luận',
  'site-admin': 'quản trị hệ thống',
};
/** Bài thường không có chủ tường → bỏ vai trò này. */
const rolesFor = (kind: Kind) => ROLES.filter((r) => kind === 'wall' || r !== 'wall-owner');

const everyone = (status: number): Expected => Object.fromEntries(ROLES.map((r) => [r, status]));
const only = (allowed: Role[], yes: number, no: number): Expected => Object.fromEntries(ROLES.map((r) => [r, allowed.includes(r) ? yes : no]));

let app: Express;
const users = {} as Record<Role, TestUser>;

beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
  for (const role of ROLES) users[role] = await signUp(app, role);
  await UserModel.updateOne({ _id: users['site-admin'].id }, { role: 'admin' });
  await befriend(app, users.author, users['wall-owner']); // đăng lên tường bạn bè thì phải là bạn bè
  await befriend(app, users.author, users.friend);
});
afterAll(disconnectTestDb);

/** Tạo một bài mới (có thăm dò ý kiến) kèm một bình luận của "người viết bình luận". */
async function newPost(kind: Kind) {
  const body: Record<string, unknown> = { content: 'bài thử', poll: { options: ['Có', 'Không'] } };
  if (kind === 'wall') body.wallOwnerId = users['wall-owner'].id;
  const post = (await as(app, users.author).post('/api/posts').send(body)).body.post.id as string;
  const comment = (await as(app, users.commenter).post('/api/comments').send({ postId: post, content: 'bình luận' })).body.comment.id as string;
  return { post, comment };
}

interface Op {
  name: string;
  expected: (kind: Kind) => Expected;
  run: (actor: TestUser, target: { post: string; comment: string }) => Promise<number>;
}

const OPS: Op[] = [
  { name: 'sửa bài', expected: () => only(['author'], 200, 403), run: async (u, t) => (await as(app, u).patch(`/api/posts/${t.post}`).send({ content: 'đã sửa' })).status },
  { name: 'xoá bài', expected: (k) => only(k === 'wall' ? ['author', 'wall-owner'] : ['author'], 200, 403), run: async (u, t) => (await as(app, u).delete(`/api/posts/${t.post}`)).status },
  { name: 'ghim bài', expected: () => only(['author'], 200, 403), run: async (u, t) => (await as(app, u).post(`/api/posts/${t.post}/pin`)).status },
  { name: 'tắt bình luận', expected: () => only(['author'], 200, 403), run: async (u, t) => (await as(app, u).post(`/api/posts/${t.post}/toggle-comments`)).status },
  {
    name: 'ghim bình luận của người khác',
    expected: (k) => only(k === 'wall' ? ['author', 'wall-owner'] : ['author'], 200, 403),
    run: async (u, t) => (await as(app, u).post(`/api/posts/${t.post}/pin-comment`).send({ commentId: t.comment })).status,
  },
  {
    name: 'xoá bình luận',
    // người viết bình luận xoá được bình luận của chính mình; người quản lý bài xoá được bình luận của người khác
    expected: (k) => only(k === 'wall' ? ['author', 'wall-owner', 'commenter'] : ['author', 'commenter'], 200, 403),
    run: async (u, t) => (await as(app, u).delete(`/api/comments/${t.comment}`)).status,
  },
  { name: 'sửa bình luận', expected: () => only(['commenter'], 200, 403), run: async (u, t) => (await as(app, u).patch(`/api/comments/${t.comment}`).send({ content: 'sửa' })).status },
  { name: 'xem bài', expected: () => everyone(200), run: async (u, t) => (await as(app, u).get(`/api/posts/${t.post}`)).status },
  { name: 'xem bình luận', expected: () => everyone(200), run: async (u, t) => (await as(app, u).get(`/api/comments?postId=${t.post}`)).status },
  { name: 'thả cảm xúc bài', expected: () => everyone(200), run: async (u, t) => (await as(app, u).post(`/api/posts/${t.post}/react`).send({ type: 'haha' })).status },
  { name: 'thả cảm xúc bình luận', expected: () => everyone(200), run: async (u, t) => (await as(app, u).post(`/api/comments/${t.comment}/react`).send({ type: 'like' })).status },
  { name: 'bình luận', expected: () => everyone(200), run: async (u, t) => (await as(app, u).post('/api/comments').send({ postId: t.post, content: 'hay' })).status },
  { name: 'trả lời bình luận', expected: () => everyone(200), run: async (u, t) => (await as(app, u).post('/api/comments').send({ postId: t.post, parentId: t.comment, content: 'đồng ý' })).status },
  { name: 'bình chọn thăm dò', expected: () => everyone(200), run: async (u, t) => (await as(app, u).post(`/api/posts/${t.post}/vote`).send({ options: [0] })).status },
  { name: 'ẩn bài khỏi bảng tin', expected: () => everyone(200), run: async (u, t) => (await as(app, u).post(`/api/posts/${t.post}/hide`)).status },
  { name: 'lưu bài', expected: () => everyone(200), run: async (u, t) => (await as(app, u).post(`/api/posts/${t.post}/save`)).status },
  { name: 'chia sẻ bài', expected: () => everyone(200), run: async (u, t) => (await as(app, u).post(`/api/posts/${t.post}/share`).send({ message: 'xem nè' })).status },
  {
    name: 'bình luận khi tác giả đã TẮT bình luận',
    expected: () => everyone(403),
    run: async (u, t) => {
      await as(app, users.author).post(`/api/posts/${t.post}/toggle-comments`);
      return (await as(app, u).post('/api/comments').send({ postId: t.post, content: 'x' })).status;
    },
  },
  {
    name: 'ghim một CÂU TRẢ LỜI (chỉ ghim được bình luận gốc)',
    expected: (k) => only(k === 'wall' ? ['author', 'wall-owner'] : ['author'], 400, 403),
    run: async (u, t) => {
      const reply = (await as(app, users.commenter).post('/api/comments').send({ postId: t.post, parentId: t.comment, content: 'trả lời' })).body.comment.id;
      return (await as(app, u).post(`/api/posts/${t.post}/pin-comment`).send({ commentId: reply })).status;
    },
  },
];

for (const kind of ['personal', 'wall'] as const) {
  const roles = rolesFor(kind);
  describe(`${kind === 'personal' ? 'Bài viết thường' : 'Bài bạn bè đăng lên TƯỜNG'} (${OPS.length} thao tác × ${roles.length} vai trò)`, () => {
    for (const op of OPS) {
      for (const role of roles) {
        const status = op.expected(kind)[role]!;
        it(`${op.name} | ${ROLE_LABEL[role]} → ${status}`, async () => {
          const target = await newPost(kind); // bài + bình luận mới cho mỗi test: thao tác này không ảnh hưởng test khác
          expect(await op.run(users[role], target)).toBe(status);
        });
      }
    }
  });
}
