import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { UserModel } from '../../server/models/User';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, TestUser } from './helpers';

// MA TRẬN QUYỀN TRONG NHÓM: 6 vai trò × 2 loại nhóm (công khai / riêng tư) × 40 thao tác.
// Mỗi ô của bảng là một test: "người có vai trò X làm thao tác Y trong nhóm loại Z thì nhận mã trạng thái nào".
// Luật chính (xem server/routes/groups/*):
//   - Chủ nhóm: mọi quyền; riêng chuyển quyền chủ nhóm, xoá nhóm, bổ nhiệm quản trị viên, đổi quyền riêng tư CHỈ chủ nhóm làm được.
//   - Quản trị viên: duyệt người / bài, xoá thành viên thường, ghim bài, xử lý báo cáo, tạo / xoá sự kiện.
//   - Thành viên: xem, đăng bài (chờ duyệt nếu nhóm bật duyệt bài), báo cáo bài, bấm tham gia sự kiện.
//   - Đang chờ duyệt / người ngoài: nhóm công khai thì XEM được; nhóm riêng tư thì không; không tương tác được.
//   - Quản trị viên HỆ THỐNG không có đặc quyền trong nhóm (gỡ nội dung vi phạm phải qua trang quản trị).

const ROLES = ['owner', 'admin', 'member', 'pending', 'outsider', 'site-admin'] as const;
type Role = (typeof ROLES)[number];
type Privacy = 'public' | 'private';
type Expected = Record<Role, number>;

const ROLE_LABEL: Record<Role, string> = {
  owner: 'chủ nhóm',
  admin: 'quản trị viên',
  member: 'thành viên',
  pending: 'đang chờ duyệt',
  outsider: 'người ngoài',
  'site-admin': 'quản trị hệ thống (không ở trong nhóm)',
};

/** Bảng kết quả theo thứ tự vai trò: chủ nhóm, quản trị viên, thành viên, chờ duyệt, người ngoài, quản trị hệ thống. */
const byRole = (owner: number, admin: number, member: number, pending: number, outsider: number, siteAdmin: number): Expected => ({
  owner, admin, member, pending, outsider, 'site-admin': siteAdmin,
});
const everyone = (status: number) => byRole(status, status, status, status, status, status);
/** Chủ nhóm, quản trị viên, thành viên được `yes`; người chưa vào nhóm nhận `no`. */
const membersOnly = (yes: number, no: number) => byRole(yes, yes, yes, no, no, no);
/** Chỉ chủ nhóm + quản trị viên được `yes`. */
const adminsOnly = (yes: number, no: number) => byRole(yes, yes, no, no, no, no);
/** Chỉ chủ nhóm được `yes`. */
const ownerOnly = (yes: number, no: number) => byRole(yes, no, no, no, no, no);
/** Nhóm công khai: ai cũng xem được; nhóm riêng tư: chỉ thành viên. */
const visibleTo = (privacy: Privacy, no: number) => (privacy === 'public' ? everyone(200) : membersOnly(200, no));

const FUTURE = new Date(Date.now() + 30 * 86400000).toISOString();

let app: Express;
let siteAdmin: TestUser;

beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
  siteAdmin = await signUp(app, 'SiteAdmin');
  await UserModel.updateOne({ _id: siteAdmin.id }, { role: 'admin' });
});
afterAll(disconnectTestDb);

/** Một nhóm đủ mọi vai trò (bật duyệt bài), một quản trị viên phụ, một sự kiện, một bài đã duyệt. */
interface Fixture {
  id: string;
  privacy: Privacy;
  users: Record<Role, TestUser>;
  /** Quản trị viên phụ: bài của họ được duyệt ngay → dùng làm "bài của người khác" để thử xem, xoá, ghim, báo cáo. */
  helper: TestUser;
  event: string;
  post: string;
}

async function buildGroup(privacy: Privacy): Promise<Fixture> {
  const [owner, admin, member, pending, outsider, helper] = await Promise.all(['Owner', 'Admin', 'Member', 'Pending', 'Outsider', 'Helper'].map((l) => signUp(app, l)));
  const id = (await as(app, owner).post('/api/groups').send({ name: `Nhóm ${privacy}`, privacy, postApproval: true })).body.group.id;
  for (const u of [admin, member, helper, pending]) await as(app, u).post(`/api/groups/${id}/join`).send({});
  for (const u of [admin, member, helper]) await as(app, owner).post(`/api/groups/${id}/members/${u.id}/approve`);
  for (const u of [admin, helper]) await as(app, owner).patch(`/api/groups/${id}/members/${u.id}`).send({ role: 'admin' });
  const event = (await as(app, owner).post(`/api/groups/${id}/events`).send({ title: 'Họp mặt', startsAt: FUTURE })).body.event.id;
  const post = (await as(app, helper).post(`/api/groups/${id}/posts`).send({ content: 'bài đã duyệt' })).body.post.id;
  return { id, privacy, users: { owner, admin, member, pending, outsider, 'site-admin': siteAdmin }, helper, event, post };
}

// ----- Tạo dữ liệu MỚI cho từng test (để thao tác của test này không ảnh hưởng test khác) -----
async function newPendingUser(g: Fixture) {
  const user = await signUp(app, 'NewPending');
  await as(app, user).post(`/api/groups/${g.id}/join`).send({});
  return user;
}
async function newMember(g: Fixture) {
  const user = await newPendingUser(g);
  await as(app, g.users.owner).post(`/api/groups/${g.id}/members/${user.id}/approve`);
  return user;
}
async function newAdmin(g: Fixture) {
  const user = await newMember(g);
  await as(app, g.users.owner).patch(`/api/groups/${g.id}/members/${user.id}`).send({ role: 'admin' });
  return user;
}
async function newApprovedPost(g: Fixture): Promise<string> {
  return (await as(app, g.helper).post(`/api/groups/${g.id}/posts`).send({ content: 'bài mới' })).body.post.id;
}
async function newPendingPost(g: Fixture): Promise<string> {
  const author = await newMember(g);
  return (await as(app, author).post(`/api/groups/${g.id}/posts`).send({ content: 'bài chờ duyệt' })).body.post.id;
}
async function newReport(g: Fixture): Promise<string> {
  const post = await newApprovedPost(g);
  const reporter = await newMember(g);
  await as(app, reporter).post(`/api/groups/${g.id}/posts/${post}/report`).send({ reason: 'spam' });
  const reports = (await as(app, g.helper).get(`/api/groups/${g.id}/reports`)).body.reports as { id: string; post: { id: string } }[];
  return reports.find((r) => r.post.id === post)!.id;
}
async function newEventByHelper(g: Fixture): Promise<string> {
  return (await as(app, g.helper).post(`/api/groups/${g.id}/events`).send({ title: 'Sự kiện khác', startsAt: FUTURE })).body.event.id;
}

interface Op {
  name: string;
  expected: (privacy: Privacy) => Expected;
  run: (actor: TestUser, g: Fixture) => Promise<number>;
  /** true: thao tác phá huỷ (rời nhóm, chuyển quyền, xoá nhóm) → chạy trên một nhóm MỚI dựng riêng cho test. */
  freshGroup?: boolean;
}

const OPS: Op[] = [
  // ----- Xem -----
  { name: 'xem thông tin nhóm', expected: () => everyone(200), run: async (u, g) => (await as(app, u).get(`/api/groups/${g.id}`)).status },
  { name: 'xem bài viết của nhóm', expected: (p) => visibleTo(p, 403), run: async (u, g) => (await as(app, u).get(`/api/groups/${g.id}/posts`)).status },
  { name: 'xem bài chờ duyệt', expected: () => membersOnly(200, 403), run: async (u, g) => (await as(app, u).get(`/api/groups/${g.id}/posts?status=pending`)).status },
  { name: 'xem danh sách thành viên', expected: (p) => visibleTo(p, 403), run: async (u, g) => (await as(app, u).get(`/api/groups/${g.id}/members`)).status },
  { name: 'xem yêu cầu tham gia', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).get(`/api/groups/${g.id}/members?status=pending`)).status },
  { name: 'xem sự kiện', expected: (p) => visibleTo(p, 403), run: async (u, g) => (await as(app, u).get(`/api/groups/${g.id}/events`)).status },
  { name: 'xem báo cáo', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).get(`/api/groups/${g.id}/reports`)).status },
  { name: 'xem chi tiết một bài đã duyệt', expected: (p) => visibleTo(p, 404), run: async (u, g) => (await as(app, u).get(`/api/posts/${g.post}`)).status },
  { name: 'xem bình luận của bài', expected: (p) => visibleTo(p, 403), run: async (u, g) => (await as(app, u).get(`/api/comments?postId=${g.post}`)).status },
  { name: 'xem chi tiết bài CHỜ DUYỆT của người khác', expected: () => adminsOnly(200, 404), run: async (u, g) => (await as(app, u).get(`/api/posts/${await newPendingPost(g)}`)).status },

  // ----- Đăng bài, tương tác -----
  { name: 'đăng bài', expected: () => membersOnly(200, 403), run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/posts`).send({ content: 'xin chào' })).status },
  { name: 'đăng bài thông báo', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/posts`).send({ content: 'thông báo', announcement: true })).status },
  {
    name: 'thả cảm xúc bài nhóm',
    // Người ngoài nhóm công khai XEM được bài nhưng không tương tác được (403); nhóm riêng tư thì như không tồn tại (404)
    expected: (p) => membersOnly(200, p === 'public' ? 403 : 404),
    run: async (u, g) => (await as(app, u).post(`/api/posts/${g.post}/react`).send({ type: 'like' })).status,
  },
  { name: 'bình luận bài nhóm', expected: () => membersOnly(200, 404), run: async (u, g) => (await as(app, u).post('/api/comments').send({ postId: g.post, content: 'hay' })).status },
  { name: 'lưu bài nhóm (không hỗ trợ)', expected: (p) => (p === 'public' ? everyone(400) : membersOnly(400, 404)), run: async (u, g) => (await as(app, u).post(`/api/posts/${g.post}/save`)).status },
  { name: 'chia sẻ bài nhóm (không hỗ trợ)', expected: (p) => (p === 'public' ? everyone(400) : membersOnly(400, 404)), run: async (u, g) => (await as(app, u).post(`/api/posts/${g.post}/share`).send({})).status },
  { name: 'sửa bài của người khác', expected: () => everyone(403), run: async (u, g) => (await as(app, u).patch(`/api/posts/${g.post}`).send({ content: 'sửa trộm' })).status },
  { name: 'ghim bài người khác lên trang cá nhân', expected: () => everyone(403), run: async (u, g) => (await as(app, u).post(`/api/posts/${g.post}/pin`)).status },
  { name: 'xoá bài người khác qua API bài viết chung', expected: () => everyone(403), run: async (u, g) => (await as(app, u).delete(`/api/posts/${await newApprovedPost(g)}`)).status },
  { name: 'báo cáo bài của người khác', expected: () => membersOnly(200, 403), run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/posts/${await newApprovedPost(g)}/report`).send({ reason: 'spam' })).status },

  // ----- Quản lý nhóm -----
  { name: 'sửa mô tả nhóm', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).patch(`/api/groups/${g.id}`).send({ description: 'mô tả mới' })).status },
  {
    name: 'đổi quyền riêng tư của nhóm',
    expected: () => ownerOnly(200, 403),
    run: async (u, g) => {
      const flipped = g.privacy === 'public' ? 'private' : 'public';
      const res = await as(app, u).patch(`/api/groups/${g.id}`).send({ privacy: flipped });
      if (res.status === 200) await as(app, g.users.owner).patch(`/api/groups/${g.id}`).send({ privacy: g.privacy }); // trả lại như cũ cho test sau
      return res.status;
    },
  },
  { name: 'duyệt yêu cầu tham gia', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/members/${(await newPendingUser(g)).id}/approve`)).status },
  { name: 'từ chối yêu cầu tham gia', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/members/${(await newPendingUser(g)).id}/reject`)).status },
  { name: 'xoá một thành viên thường', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).delete(`/api/groups/${g.id}/members/${(await newMember(g)).id}`)).status },
  { name: 'xoá một quản trị viên', expected: () => ownerOnly(200, 403), run: async (u, g) => (await as(app, u).delete(`/api/groups/${g.id}/members/${(await newAdmin(g)).id}`)).status },
  { name: 'xoá chủ nhóm', expected: () => everyone(403), run: async (u, g) => (await as(app, u).delete(`/api/groups/${g.id}/members/${g.users.owner.id}`)).status },
  { name: 'bổ nhiệm quản trị viên', expected: () => ownerOnly(200, 403), run: async (u, g) => (await as(app, u).patch(`/api/groups/${g.id}/members/${(await newMember(g)).id}`).send({ role: 'admin' })).status },
  {
    name: 'ghim bài',
    expected: () => adminsOnly(200, 403),
    run: async (u, g) => {
      const post = await newApprovedPost(g);
      const res = await as(app, u).post(`/api/groups/${g.id}/posts/${post}/pin`);
      if (res.status === 200) await as(app, g.users.owner).post(`/api/groups/${g.id}/posts/${post}/pin`); // bỏ ghim (nhóm chỉ ghim tối đa 3 bài)
      return res.status;
    },
  },
  { name: 'duyệt bài', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/posts/${await newPendingPost(g)}/approve`)).status },
  { name: 'từ chối bài', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/posts/${await newPendingPost(g)}/reject`)).status },
  { name: 'xoá bài của người khác', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).delete(`/api/groups/${g.id}/posts/${await newApprovedPost(g)}`)).status },
  { name: 'xử lý báo cáo', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/reports/${await newReport(g)}/resolve`).send({ action: 'dismiss' })).status },

  // ----- Sự kiện -----
  { name: 'tạo sự kiện', expected: () => adminsOnly(201, 403), run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/events`).send({ title: 'Sự kiện mới', startsAt: FUTURE })).status },
  { name: 'bấm "Sẽ tham gia" sự kiện', expected: () => membersOnly(200, 403), run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/events/${g.event}/rsvp`).send({ status: 'going' })).status },
  { name: 'xoá sự kiện do người khác tạo', expected: () => adminsOnly(200, 403), run: async (u, g) => (await as(app, u).delete(`/api/groups/${g.id}/events/${await newEventByHelper(g)}`)).status },

  // ----- Tham gia / rời nhóm -----
  {
    name: 'xin tham gia',
    // Đã là thành viên / đã xin rồi → 409; người ngoài gửi được yêu cầu (test huỷ yêu cầu ngay sau đó để giữ nguyên vai trò)
    expected: () => byRole(409, 409, 409, 409, 200, 200),
    run: async (u, g) => {
      const res = await as(app, u).post(`/api/groups/${g.id}/join`).send({});
      if (res.status === 200) await as(app, u).delete(`/api/groups/${g.id}/join`);
      return res.status;
    },
  },
  {
    name: 'rời nhóm / huỷ yêu cầu',
    // Chủ nhóm không rời được (400); thành viên rời được; người chờ duyệt huỷ được yêu cầu; người ngoài: chưa tham gia (404)
    expected: () => byRole(400, 200, 200, 200, 404, 404),
    freshGroup: true,
    run: async (u, g) => (await as(app, u).delete(`/api/groups/${g.id}/join`)).status,
  },
  { name: 'chuyển quyền chủ nhóm', expected: () => ownerOnly(200, 403), freshGroup: true, run: async (u, g) => (await as(app, u).post(`/api/groups/${g.id}/transfer`).send({ userId: g.users.member.id })).status },
  { name: 'xoá nhóm', expected: () => ownerOnly(200, 403), freshGroup: true, run: async (u, g) => (await as(app, u).delete(`/api/groups/${g.id}`)).status },
];

for (const privacy of ['public', 'private'] as const) {
  describe(`Nhóm ${privacy === 'public' ? 'CÔNG KHAI' : 'RIÊNG TƯ'} (${OPS.length} thao tác × ${ROLES.length} vai trò)`, () => {
    let shared: Fixture;
    beforeAll(async () => {
      shared = await buildGroup(privacy);
    });
    for (const op of OPS) {
      for (const role of ROLES) {
        const status = op.expected(privacy)[role];
        it(`${op.name} | ${ROLE_LABEL[role]} → ${status}`, async () => {
          const g = op.freshGroup ? await buildGroup(privacy) : shared;
          expect(await op.run(g.users[role], g)).toBe(status);
        });
      }
    }
  });
}
