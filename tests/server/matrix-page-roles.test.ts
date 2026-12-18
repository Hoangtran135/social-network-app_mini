import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { UserModel } from '../../server/models/User';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, TestUser } from './helpers';

// MA TRẬN QUYỀN TRÊN TRANG (FANPAGE): 7 vai trò × 26 thao tác.
// Luật chính (xem thư mục server/routes/pages/):
//   - Chủ trang: mọi quyền; thêm / gỡ quản trị viên và xoá trang CHỈ chủ trang làm được.
//   - Quản trị viên: sửa trang, xem thống kê + người theo dõi, đăng / ghim / xoá bài của trang, quản lý bình luận trong bài của trang.
//   - Ai cũng xem được trang, bài và đánh giá; người có quan hệ CHẶN với chủ trang (bất kỳ chiều nào) không thấy bài
//     do chủ trang đăng, không theo dõi / đánh giá được trang.
//   - Quản trị viên của trang không tự đánh giá trang mình. Quản trị viên hệ thống không có đặc quyền trên trang.

const ROLES = ['owner', 'admin', 'follower', 'stranger', 'blocked-by-owner', 'blocks-owner', 'site-admin'] as const;
type Role = (typeof ROLES)[number];
type Expected = Record<Role, number>;

const ROLE_LABEL: Record<Role, string> = {
  owner: 'chủ trang',
  admin: 'quản trị viên trang',
  follower: 'người theo dõi',
  stranger: 'người lạ',
  'blocked-by-owner': 'bị chủ trang chặn',
  'blocks-owner': 'đã chặn chủ trang',
  'site-admin': 'quản trị hệ thống',
};

const byRole = (owner: number, admin: number, follower: number, stranger: number, blockedByOwner: number, blocksOwner: number, siteAdmin: number): Expected => ({
  owner, admin, follower, stranger, 'blocked-by-owner': blockedByOwner, 'blocks-owner': blocksOwner, 'site-admin': siteAdmin,
});
const everyone = (status: number) => byRole(status, status, status, status, status, status, status);
const pageAdmins = (yes: number, no: number) => byRole(yes, yes, no, no, no, no, no);
const ownerOnly = (yes: number, no: number) => byRole(yes, no, no, no, no, no, no);
/** Ai cũng `yes`, trừ hai vai trò có quan hệ chặn với chủ trang nhận `no`. */
const exceptBlocked = (yes: number, no: number) => byRole(yes, yes, yes, yes, no, no, yes);

let app: Express;
let siteAdmin: TestUser;

beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
  siteAdmin = await signUp(app, 'SiteAdmin');
  await UserModel.updateOne({ _id: siteAdmin.id }, { role: 'admin' });
});
afterAll(disconnectTestDb);

interface Fixture {
  id: string;
  users: Record<Role, TestUser>;
  /** Người viết bình luận (để thử ghim / xoá bình luận của người khác). */
  commenter: TestUser;
  /** Bài của trang do chủ trang đăng. */
  post: string;
}

async function buildPage(): Promise<Fixture> {
  const [owner, admin, follower, stranger, blockedByOwner, blocksOwner, commenter] = await Promise.all(
    ['Owner', 'Admin', 'Follower', 'Stranger', 'BlockedByOwner', 'BlocksOwner', 'Commenter'].map((l) => signUp(app, l))
  );
  const id = (await as(app, owner).post('/api/pages').send({ name: 'Trang thử nghiệm' })).body.page.id;
  await as(app, owner).post(`/api/pages/${id}/admins`).send({ userId: admin.id });
  await as(app, follower).post(`/api/pages/${id}/follow`);
  await as(app, owner).post(`/api/users/${blockedByOwner.id}/block`);
  await as(app, blocksOwner).post(`/api/users/${owner.id}/block`);
  const post = (await as(app, owner).post(`/api/pages/${id}/posts`).send({ content: 'bài của trang' })).body.post.id;
  const users = { owner, admin, follower, stranger, 'blocked-by-owner': blockedByOwner, 'blocks-owner': blocksOwner, 'site-admin': siteAdmin };
  return { id, users, commenter, post };
}

// ----- Dữ liệu mới cho từng test -----
async function newPagePost(g: Fixture): Promise<string> {
  return (await as(app, g.users.owner).post(`/api/pages/${g.id}/posts`).send({ content: 'bài mới của trang' })).body.post.id;
}
async function newPageAdmin(g: Fixture): Promise<TestUser> {
  const user = await signUp(app, 'NewAdmin');
  await as(app, g.users.owner).post(`/api/pages/${g.id}/admins`).send({ userId: user.id });
  return user;
}
async function newComment(g: Fixture): Promise<string> {
  return (await as(app, g.commenter).post('/api/comments').send({ postId: g.post, content: 'bình luận' })).body.comment.id;
}

interface Op {
  name: string;
  expected: Expected;
  run: (actor: TestUser, g: Fixture, role: Role) => Promise<number>;
  /** true: thao tác phá huỷ → chạy trên một trang MỚI. */
  freshPage?: boolean;
}

const OPS: Op[] = [
  // ----- Xem -----
  { name: 'xem trang', expected: everyone(200), run: async (u, g) => (await as(app, u).get(`/api/pages/${g.id}`)).status },
  { name: 'xem đánh giá', expected: everyone(200), run: async (u, g) => (await as(app, u).get(`/api/pages/${g.id}/reviews`)).status },
  {
    name: 'thấy bài của chủ trang trong danh sách bài của trang',
    expected: exceptBlocked(200, 404),
    run: async (u, g) => {
      const posts = (await as(app, u).get(`/api/pages/${g.id}/posts`)).body.posts as { id: string }[];
      return posts.some((p) => p.id === g.post) ? 200 : 404;
    },
  },
  { name: 'xem chi tiết bài của trang', expected: exceptBlocked(200, 404), run: async (u, g) => (await as(app, u).get(`/api/posts/${g.post}`)).status },
  { name: 'xem thống kê', expected: pageAdmins(200, 403), run: async (u, g) => (await as(app, u).get(`/api/pages/${g.id}/insights`)).status },
  { name: 'xem danh sách người theo dõi', expected: pageAdmins(200, 403), run: async (u, g) => (await as(app, u).get(`/api/pages/${g.id}/followers`)).status },

  // ----- Tương tác -----
  { name: 'thả cảm xúc bài của trang', expected: exceptBlocked(200, 404), run: async (u, g) => (await as(app, u).post(`/api/posts/${g.post}/react`).send({ type: 'love' })).status },
  { name: 'bình luận bài của trang', expected: exceptBlocked(200, 404), run: async (u, g) => (await as(app, u).post('/api/comments').send({ postId: g.post, content: 'tuyệt' })).status },
  {
    name: 'theo dõi trang',
    expected: exceptBlocked(200, 403),
    run: async (u, g, role) => {
      const res = await as(app, u).post(`/api/pages/${g.id}/follow`);
      if (res.status === 200 && role !== 'follower') await as(app, u).delete(`/api/pages/${g.id}/follow`); // giữ nguyên vai trò cho test sau
      return res.status;
    },
  },
  {
    name: 'bỏ theo dõi trang (bấm khi chưa theo dõi vẫn không lỗi)',
    expected: everyone(200),
    run: async (u, g, role) => {
      const res = await as(app, u).delete(`/api/pages/${g.id}/follow`);
      if (role === 'follower') await as(app, u).post(`/api/pages/${g.id}/follow`); // theo dõi lại
      return res.status;
    },
  },
  {
    name: 'đánh giá trang',
    // Quản trị viên không tự đánh giá trang mình; người có quan hệ chặn với chủ trang không đánh giá được
    expected: byRole(403, 403, 200, 200, 403, 403, 200),
    run: async (u, g) => (await as(app, u).post(`/api/pages/${g.id}/reviews`).send({ rating: 4, text: 'ổn' })).status,
  },
  { name: 'xoá đánh giá của mình (chưa có vẫn không lỗi)', expected: everyone(200), run: async (u, g) => (await as(app, u).delete(`/api/pages/${g.id}/reviews`)).status },

  // ----- Quản lý trang -----
  { name: 'sửa thông tin trang', expected: pageAdmins(200, 403), run: async (u, g) => (await as(app, u).patch(`/api/pages/${g.id}`).send({ description: 'mô tả mới' })).status },
  { name: 'đăng bài với tư cách trang', expected: pageAdmins(200, 403), run: async (u, g) => (await as(app, u).post(`/api/pages/${g.id}/posts`).send({ content: 'bài mới' })).status },
  {
    name: 'ghim bài của trang',
    expected: pageAdmins(200, 403),
    run: async (u, g) => {
      const post = await newPagePost(g);
      const res = await as(app, u).post(`/api/pages/${g.id}/posts/${post}/pin`);
      if (res.status === 200) await as(app, g.users.owner).post(`/api/pages/${g.id}/posts/${post}/pin`); // bỏ ghim (tối đa 3 bài ghim)
      return res.status;
    },
  },
  { name: 'xoá bài của trang', expected: pageAdmins(200, 403), run: async (u, g) => (await as(app, u).delete(`/api/pages/${g.id}/posts/${await newPagePost(g)}`)).status },
  {
    name: 'ghim bình luận trong bài của trang',
    expected: pageAdmins(200, 403),
    run: async (u, g) => {
      const commentId = await newComment(g);
      const res = await as(app, u).post(`/api/posts/${g.post}/pin-comment`).send({ commentId });
      if (res.status === 200) await as(app, g.users.owner).post(`/api/posts/${g.post}/pin-comment`).send({ commentId }); // bỏ ghim
      return res.status;
    },
  },
  { name: 'xoá bình luận của người khác trong bài của trang', expected: pageAdmins(200, 403), run: async (u, g) => (await as(app, u).delete(`/api/comments/${await newComment(g)}`)).status },
  // Sửa / xoá bài qua API bài viết chung: chỉ TÁC GIẢ (chủ trang đăng bài này), quản trị viên khác của trang cũng không được
  { name: 'sửa bài do chủ trang đăng', expected: ownerOnly(200, 403), run: async (u, g) => (await as(app, u).patch(`/api/posts/${g.post}`).send({ content: 'bài của trang (đã sửa)' })).status },
  { name: 'xoá bài do chủ trang đăng qua API bài viết chung', expected: ownerOnly(200, 403), run: async (u, g) => (await as(app, u).delete(`/api/posts/${await newPagePost(g)}`)).status },

  // ----- Quản trị viên của trang -----
  { name: 'thêm quản trị viên', expected: ownerOnly(200, 403), run: async (u, g) => (await as(app, u).post(`/api/pages/${g.id}/admins`).send({ userId: (await signUp(app, 'Candidate')).id })).status },
  { name: 'gỡ một quản trị viên khác', expected: ownerOnly(200, 403), run: async (u, g) => (await as(app, u).delete(`/api/pages/${g.id}/admins/${(await newPageAdmin(g)).id}`)).status },
  {
    name: 'tự gỡ vai trò quản trị của chính mình',
    // Chủ trang không bị gỡ (400); quản trị viên tự rời được; người không phải quản trị viên → 404
    expected: byRole(400, 200, 404, 404, 404, 404, 404),
    freshPage: true,
    run: async (u, g) => (await as(app, u).delete(`/api/pages/${g.id}/admins/${u.id}`)).status,
  },
  { name: 'gỡ chủ trang khỏi trang', expected: everyone(400), run: async (u, g) => (await as(app, u).delete(`/api/pages/${g.id}/admins/${g.users.owner.id}`)).status },
  { name: 'xoá trang', expected: ownerOnly(200, 403), freshPage: true, run: async (u, g) => (await as(app, u).delete(`/api/pages/${g.id}`)).status },
];

describe(`Ma trận quyền trên trang (${OPS.length} thao tác × ${ROLES.length} vai trò)`, () => {
  let shared: Fixture;
  beforeAll(async () => {
    shared = await buildPage();
  });
  for (const op of OPS) {
    for (const role of ROLES) {
      const status = op.expected[role];
      it(`${op.name} | ${ROLE_LABEL[role]} → ${status}`, async () => {
        const g = op.freshPage ? await buildPage() : shared;
        expect(await op.run(g.users[role], g, role)).toBe(status);
      });
    }
  }
});
