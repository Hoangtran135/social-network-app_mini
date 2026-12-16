import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import http from 'http';
import type { AddressInfo } from 'net';
import { io as connect, Socket } from 'socket.io-client';
import request from 'supertest';
import mongoose from 'mongoose';
import type { Express } from 'express';
import { setupSocketServer } from '../../server/socketServer';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, befriend, bogusId, TestUser } from './helpers';
import { PostModel } from '../../server/models/Post';
import { resetTrendingCache } from '../../server/routes/trending.routes';

// Nhóm & fanpage đa dạng: thăm dò ý kiến, ghim bài, bài thông báo, chủ đề + gợi ý theo sở thích, đánh giá trang, liên hệ / nút CTA,
// xu hướng, và realtime (cập nhật nhóm / trang, đồng bộ đã đọc, cảm xúc bình luận).

let app: Express;
let server: http.Server;
let url: string;
const sockets: Socket[] = [];
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
  server = http.createServer(app);
  setupSocketServer(server);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(async () => {
  sockets.forEach((s) => s.disconnect());
  await new Promise((resolve) => server.close(resolve));
  await disconnectTestDb();
});

const api = (u: Pick<TestUser, 'token'>) => as(app, u);
const settle = (ms = 250) => new Promise((r) => setTimeout(r, ms));
async function listen(user: TestUser, events: string[]) {
  const socket = connect(url, { auth: { token: user.token }, transports: ['websocket'], forceNew: true });
  sockets.push(socket);
  const received: Record<string, unknown[]> = Object.fromEntries(events.map((e) => [e, []]));
  events.forEach((e) => socket.on(e, (p) => received[e].push(p)));
  await new Promise<void>((resolve, reject) => {
    socket.on('connect', () => resolve());
    socket.on('connect_error', reject);
  });
  await settle(60);
  return received;
}
const mkGroup = async (owner: TestUser, data: Record<string, unknown> = {}) => (await api(owner).post('/api/groups').send({ name: 'Nhóm thử', ...data })).body.group as { id: string; topics: string[] };
const addMember = async (g: { id: string }, owner: TestUser, u: TestUser, role?: 'admin') => {
  await api(u).post(`/api/groups/${g.id}/join`).send({});
  await api(owner).post(`/api/groups/${g.id}/members/${u.id}/approve`);
  if (role) await api(owner).patch(`/api/groups/${g.id}/members/${u.id}`).send({ role });
};
const mkPage = async (owner: TestUser, data: Record<string, unknown> = {}) => (await api(owner).post('/api/pages').send({ name: 'Trang thử', ...data })).body.page as { id: string; topics: string[] };
const poll = (extra: Record<string, unknown> = {}) => ({ options: ['Cà phê', 'Trà', 'Nước cam'], ...extra });
/** Người vừa đăng ký qua API (chỉ có token + user) → dạng TestUser tối thiểu để dùng với các helper. */
const asUser = (reg: { token: string; user: { id: string } }) => ({ id: reg.user.id, token: reg.token }) as TestUser;
const vote = (u: TestUser, postId: string, options: number[]) => api(u).post(`/api/posts/${postId}/vote`).send({ options });

describe('Thăm dò ý kiến', () => {
  const create = async (u: TestUser, p = poll(), content = 'Bạn thích uống gì?') => (await api(u).post('/api/posts').send({ content, poll: p })).body.post as { id: string; poll: { options: { text: string; votes: number }[]; myVotes: number[]; totalVoters: number; multiple: boolean; endsAt?: string } };

  it('đăng bài thăm dò (có thể không có chữ); chưa ai bình chọn → 0 phiếu; không lộ ai chọn gì', async () => {
    const a = await signUp(app);
    const p = await create(a);
    expect(p.poll).toMatchObject({ options: [{ text: 'Cà phê', votes: 0 }, { text: 'Trà', votes: 0 }, { text: 'Nước cam', votes: 0 }], multiple: false, totalVoters: 0, myVotes: [] });
    expect((await api(a).post('/api/posts').send({ poll: poll() })).status).toBe(200); // chỉ có thăm dò, không chữ
    expect(JSON.stringify(p.poll)).not.toContain(a.id);
  });

  it('kiểm tra dữ liệu: cần 2–6 lựa chọn không rỗng; thời hạn 1 giờ – 30 ngày', async () => {
    const a = await signUp(app);
    const bad = (p: unknown) => api(a).post('/api/posts').send({ content: 'x', poll: p });
    expect((await bad({ options: ['Chỉ một'] })).status).toBe(400);
    expect((await bad({ options: ['a', 'b', 'c', 'd', 'e', 'f', 'g'] })).status).toBe(400);
    expect((await bad({ options: ['a', ''] })).status).toBe(400);
    expect((await bad({ options: ['a', 'b'], durationHours: 0 })).status).toBe(400);
    expect((await bad({ options: ['a', 'b'], durationHours: 24 * 31 })).status).toBe(400);
    expect((await bad({ options: ['a', 'b'], durationHours: 24 })).body.post.poll.endsAt).toBeDefined();
  });

  it('bình chọn → đếm đúng, myVotes của mình; bình chọn lại thì ĐỔI lựa chọn (không cộng dồn); rút phiếu bằng mảng rỗng', async () => {
    const author = await signUp(app);
    const voter = await signUp(app);
    const other = await signUp(app);
    const p = await create(author);
    const first = await vote(voter, p.id, [1]);
    expect(first.body.post.poll).toMatchObject({ options: [{ votes: 0 }, { votes: 1 }, { votes: 0 }], myVotes: [1], totalVoters: 1 });
    await vote(other, p.id, [1]);
    const changed = await vote(voter, p.id, [2]);
    expect(changed.body.post.poll).toMatchObject({ options: [{ votes: 0 }, { votes: 1 }, { votes: 1 }], myVotes: [2], totalVoters: 2 });
    const withdrawn = await vote(voter, p.id, []);
    expect(withdrawn.body.post.poll).toMatchObject({ options: [{ votes: 0 }, { votes: 1 }, { votes: 0 }], myVotes: [], totalVoters: 1 });
    expect((await api(other).get(`/api/posts/${p.id}`)).body.post.poll.myVotes).toEqual([1]); // mỗi người thấy lựa chọn của riêng mình
  });

  it('thăm dò chọn nhiều: chọn được nhiều lựa chọn; chọn một: gửi nhiều lựa chọn → 400', async () => {
    const author = await signUp(app);
    const voter = await signUp(app);
    const single = await create(author);
    const multi = await create(author, poll({ multiple: true }));
    expect((await vote(voter, single.id, [0, 1])).status).toBe(400);
    const res = await vote(voter, multi.id, [0, 2, 2]); // trùng chỉ tính một
    expect(res.body.post.poll).toMatchObject({ options: [{ votes: 1 }, { votes: 0 }, { votes: 1 }], myVotes: [0, 2], totalVoters: 1, multiple: true });
  });

  it('nhiều người bình chọn CÙNG LÚC không mất phiếu', async () => {
    const author = await signUp(app);
    const voters = await Promise.all(Array.from({ length: 8 }, () => signUp(app)));
    const p = await create(author);
    await Promise.all(voters.map((v, i) => vote(v, p.id, [i % 3])));
    const res = (await api(author).get(`/api/posts/${p.id}`)).body.post.poll;
    expect(res.options.map((o: { votes: number }) => o.votes).reduce((a: number, b: number) => a + b, 0)).toBe(8);
    expect(res.totalVoters).toBe(8);
  });

  it('lỗi: lựa chọn không tồn tại → 400; không phải thăm dò / không có bài → 404; hết hạn → 400; dữ liệu sai → 400; chưa đăng nhập → 401', async () => {
    const author = await signUp(app);
    const voter = await signUp(app);
    const p = await create(author, poll({ durationHours: 1 }));
    expect((await vote(voter, p.id, [3])).status).toBe(400);
    const plain = (await api(author).post('/api/posts').send({ content: 'Không có thăm dò' })).body.post;
    expect((await vote(voter, plain.id, [0])).status).toBe(404);
    expect((await vote(voter, bogusId, [0])).status).toBe(404);
    expect((await api(voter).post(`/api/posts/${p.id}/vote`).send({ options: ['a'] })).status).toBe(400);
    expect((await request(app).post(`/api/posts/${p.id}/vote`).send({ options: [0] })).status).toBe(401);
    await PostModel.collection.updateOne({ _id: new mongoose.Types.ObjectId(p.id) }, { $set: { 'poll.endsAt': new Date(Date.now() - 1000) } });
    expect((await vote(voter, p.id, [0])).body.error).toMatch(/đã kết thúc/);
  });

  it('quyền xem: bài "chỉ mình tôi" / của người chặn mình → không bình chọn được; bài nhóm: phải là thành viên', async () => {
    const author = await signUp(app);
    const stranger = await signUp(app);
    const priv = await create(author);
    await api(author).patch(`/api/posts/${priv.id}`).send({ privacy: 'only_me' });
    expect((await vote(stranger, priv.id, [0])).status).toBe(404);

    const group = await mkGroup(author);
    const member = await signUp(app);
    await addMember(group, author, member);
    const gp = (await api(author).post(`/api/groups/${group.id}/posts`).send({ content: 'Họp nhóm lúc mấy giờ?', poll: poll() })).body.post;
    expect((await vote(member, gp.id, [0])).body.post.poll.totalVoters).toBe(1);
    expect((await vote(stranger, gp.id, [0])).status).toBe(403);
  });

  it('bình chọn phát realtime post:update tới người đang xem (số phiếu mới, không lộ myVotes)', async () => {
    const author = await signUp(app);
    const watcher = await signUp(app);
    const voter = await signUp(app);
    const p = await create(author);
    const inbox = await listen(watcher, ['post:update']);
    await vote(voter, p.id, [0]);
    await settle();
    expect(inbox['post:update']).toHaveLength(1);
    const payload = inbox['post:update'][0] as { post: { id: string; poll: { options: { votes: number }[]; myVotes: number[] } } };
    expect(payload.post.id).toBe(p.id);
    expect(payload.post.poll.options[0].votes).toBe(1);
    expect(payload.post.poll.myVotes).toEqual([]);
  });

  it('thăm dò trong bài trang và bài nhóm', async () => {
    const owner = await signUp(app);
    const page = await mkPage(owner);
    const pagePost = await api(owner).post(`/api/pages/${page.id}/posts`).send({ poll: poll() });
    expect(pagePost.body.post.poll.options).toHaveLength(3);
    const group = await mkGroup(owner);
    expect((await api(owner).post(`/api/groups/${group.id}/posts`).send({ poll: poll() })).body.post.poll.options).toHaveLength(3);
  });
});

describe('Ghim bài và bài thông báo của nhóm', () => {
  const setup = async () => {
    const owner = await signUp(app);
    const admin = await signUp(app);
    const member = await signUp(app);
    const group = await mkGroup(owner);
    await addMember(group, owner, admin, 'admin');
    await addMember(group, owner, member);
    return { owner, admin, member, group };
  };
  const gpost = async (u: TestUser, g: { id: string }, content: string, extra: Record<string, unknown> = {}) => (await api(u).post(`/api/groups/${g.id}/posts`).send({ content, ...extra })).body.post as { id: string };
  const list = async (u: TestUser, g: { id: string }) => ((await api(u).get(`/api/groups/${g.id}/posts`)).body.posts as { id: string; pinned: boolean; announcement?: boolean }[]);

  it('quản trị viên ghim → bài lên đầu dù cũ; bỏ ghim → về đúng chỗ; thành viên thường không ghim được; tối đa 3 bài', async () => {
    const { owner, admin, member, group } = await setup();
    const old = await gpost(member, group, 'Bài cũ');
    for (let i = 0; i < 3; i++) await gpost(member, group, `Bài mới ${i}`);
    expect((await api(member).post(`/api/groups/${group.id}/posts/${old.id}/pin`)).status).toBe(403);
    expect((await api(admin).post(`/api/groups/${group.id}/posts/${old.id}/pin`)).body.post.pinned).toBe(true);
    expect((await list(member, group))[0]).toMatchObject({ id: old.id, pinned: true });
    expect((await api(owner).post(`/api/groups/${group.id}/posts/${old.id}/pin`)).body.post.pinned).toBe(false);
    expect((await list(member, group))[0].id).not.toBe(old.id);

    const three = [await gpost(owner, group, 'G1'), await gpost(owner, group, 'G2'), await gpost(owner, group, 'G3'), await gpost(owner, group, 'G4')];
    for (const p of three.slice(0, 3)) expect((await api(owner).post(`/api/groups/${group.id}/posts/${p.id}/pin`)).status).toBe(200);
    const over = await api(owner).post(`/api/groups/${group.id}/posts/${three[3].id}/pin`);
    expect(over.status).toBe(400);
    expect(over.body.error).toMatch(/tối đa 3/);
  });

  it('chỉ ghim bài đã duyệt của chính nhóm đó: bài không có / bài chờ duyệt / bài nhóm khác → 404', async () => {
    const { owner, member, group } = await setup();
    await api(owner).patch(`/api/groups/${group.id}`).send({ postApproval: true });
    const pending = await gpost(member, group, 'Chờ duyệt');
    expect((await api(owner).post(`/api/groups/${group.id}/posts/${pending.id}/pin`)).status).toBe(404);
    expect((await api(owner).post(`/api/groups/${group.id}/posts/${bogusId}/pin`)).status).toBe(404);
    const other = await mkGroup(owner, { name: 'Nhóm khác' });
    const foreign = await gpost(owner, other, 'Bài nhóm khác');
    expect((await api(owner).post(`/api/groups/${group.id}/posts/${foreign.id}/pin`)).status).toBe(404);
  });

  it('ghim phát realtime post:update cho thành viên (trừ người ghim)', async () => {
    const { owner, member, group } = await setup();
    const p = await gpost(member, group, 'Sẽ được ghim');
    const inbox = await listen(member, ['post:update']);
    await api(owner).post(`/api/groups/${group.id}/posts/${p.id}/pin`);
    await settle();
    expect((inbox['post:update'][0] as { post: { id: string; pinned: boolean } }).post).toMatchObject({ id: p.id, pinned: true });
  });

  it('bài THÔNG BÁO: chỉ quản trị viên đăng được (thành viên thường → 403); luôn đứng đầu, trước cả bài ghim', async () => {
    const { owner, member, group } = await setup();
    expect((await api(member).post(`/api/groups/${group.id}/posts`).send({ content: 'Giả làm thông báo', announcement: true })).status).toBe(403);
    const normal = await gpost(member, group, 'Bài thường');
    await api(owner).post(`/api/groups/${group.id}/posts/${normal.id}/pin`);
    const notice = await gpost(owner, group, 'Họp nhóm tối nay', { announcement: true });
    const posts = await list(member, group);
    expect(posts[0]).toMatchObject({ id: notice.id, announcement: true });
    expect(posts[1].id).toBe(normal.id);
  });
});

describe('Ghim bài của trang', () => {
  it('quản trị viên trang ghim → bài lên đầu; người khác → 403; tối đa 3; bài không có → 404', async () => {
    const owner = await signUp(app);
    const fan = await signUp(app);
    const page = await mkPage(owner);
    const first = (await api(owner).post(`/api/pages/${page.id}/posts`).send({ content: 'Bài đầu' })).body.post;
    for (let i = 0; i < 3; i++) await api(owner).post(`/api/pages/${page.id}/posts`).send({ content: `Bài ${i}` });
    expect((await api(fan).post(`/api/pages/${page.id}/posts/${first.id}/pin`)).status).toBe(403);
    expect((await api(owner).post(`/api/pages/${page.id}/posts/${first.id}/pin`)).body.post.pinned).toBe(true);
    expect((await api(fan).get(`/api/pages/${page.id}/posts`)).body.posts[0].id).toBe(first.id);
    expect((await api(owner).post(`/api/pages/${page.id}/posts/${bogusId}/pin`)).status).toBe(404);
    const others = (await api(owner).get(`/api/pages/${page.id}/posts`)).body.posts.slice(1, 4);
    for (const p of others.slice(0, 2)) await api(owner).post(`/api/pages/${page.id}/posts/${p.id}/pin`);
    expect((await api(owner).post(`/api/pages/${page.id}/posts/${others[2].id}/pin`)).status).toBe(400);
    expect((await api(owner).post(`/api/pages/${page.id}/posts/${first.id}/pin`)).body.post.pinned).toBe(false);
  });
});

describe('Chủ đề của nhóm / trang và gợi ý theo sở thích', () => {
  it('tự gán chủ đề theo tên + mô tả; chọn tay thì dùng; sửa tên → gán lại; sửa không liên quan → giữ', async () => {
    const owner = await signUp(app);
    expect((await mkGroup(owner, { name: 'Hội yêu du lịch bụi', description: 'Chia sẻ lịch trình phượt' })).topics).toEqual(['du-lich']);
    expect((await mkGroup(owner, { name: 'Nhóm trò chuyện', topics: ['game', 'sach'] })).topics).toEqual(['game', 'sach']);
    const g = await mkGroup(owner, { name: 'Nhóm nấu ăn tại nhà', description: 'Công thức mỗi ngày' });
    expect(g.topics).toContain('am-thuc');
    const renamed = await api(owner).patch(`/api/groups/${g.id}`).send({ name: 'Nhóm chạy bộ mỗi sáng', description: 'Tập thể thao' });
    expect(renamed.body.group.topics).toEqual(['the-thao']);
    expect((await api(owner).patch(`/api/groups/${g.id}`).send({ postApproval: true })).body.group.topics).toEqual(['the-thao']);
    expect((await mkPage(owner, { name: 'Tiệm cà phê Góc Phố', description: 'Bánh ngọt, trà sữa' })).topics).toContain('am-thuc');
    expect((await api(owner).post('/api/groups').send({ name: 'Xx', topics: ['bay-gio'] })).status).toBe(400);
  });

  it('lọc danh sách nhóm / trang theo chủ đề (?topic=)', async () => {
    const owner = await signUp(app);
    const viewer = await signUp(app);
    const travel = await mkGroup(owner, { name: 'Du lịch Đà Lạt', description: 'Chuyến đi, khách sạn' });
    await mkGroup(owner, { name: 'Lập trình React', description: 'Công nghệ, code' });
    const ids = ((await api(viewer).get('/api/groups?topic=du-lich')).body.groups as { id: string }[]).map((g) => g.id);
    expect(ids).toContain(travel.id);
    expect(((await api(viewer).get('/api/groups?topic=du-lich')).body.groups as { topics: string[] }[]).every((g) => g.topics.includes('du-lich'))).toBe(true);
    expect((await api(viewer).get('/api/groups?topic=khong-co')).status).toBe(200); // chủ đề lạ → bỏ qua, không lỗi
    const page = await mkPage(owner, { name: 'Du lịch Việt Xanh', description: 'Tour trong nước' });
    expect(((await api(viewer).get('/api/pages?topic=du-lich')).body.pages as { id: string }[]).map((p) => p.id)).toContain(page.id);
  });

  it('GET /groups/suggested: nhóm hợp sở thích + có bạn bè tham gia lên đầu, kèm lý do; không gồm nhóm đã tham gia / đang chờ duyệt', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    const viewer = (await request(app).post('/api/auth/register').send({ name: 'Mê du lịch', username: `ml_${Date.now()}`, email: `ml_${Date.now()}@t.vn`, password: 'secret123', interests: ['du-lich'] })).body;
    const match = await mkGroup(owner, { name: 'Phượt khắp Việt Nam', description: 'Du lịch, chuyến đi' });
    const withFriend = await mkGroup(owner, { name: 'Nhóm tám chuyện' });
    const joined = await mkGroup(owner, { name: 'Du lịch đã tham gia' });
    const waiting = await mkGroup(owner, { name: 'Du lịch đang chờ' });
    await api(friend).post('/api/friends/requests').send({ targetUserId: viewer.user.id }).then(async (r) => api(viewer).post(`/api/friends/requests/${r.body.request.id}/accept`));
    await addMember(withFriend, owner, friend);
    await addMember(joined, owner, asUser(viewer));
    await api(viewer).post(`/api/groups/${waiting.id}/join`).send({});

    const res = (await api(viewer).get('/api/groups/suggested?limit=50')).body.groups as { id: string; reasons: string[]; myStatus: string | null }[];
    const ids = res.map((g) => g.id);
    expect(ids).toContain(match.id);
    expect(ids).not.toContain(joined.id);
    expect(ids).not.toContain(waiting.id);
    expect(res.find((g) => g.id === match.id)?.reasons).toEqual(['Cùng quan tâm: Du lịch']);
    expect(res.find((g) => g.id === withFriend.id)?.reasons).toEqual(['1 bạn bè đã tham gia']);
    expect(ids.indexOf(match.id)).toBeLessThan(ids.indexOf(withFriend.id));
    expect(res.every((g) => g.myStatus === null)).toBe(true);
    expect((await api(viewer).get('/api/groups/suggested?limit=1')).body.groups).toHaveLength(1);
  });

  it('GET /pages/suggested: trang hợp sở thích + bạn bè đang theo dõi lên đầu; loại trang đã theo dõi / mình quản trị', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    const viewer = (await request(app).post('/api/auth/register').send({ name: 'Mê sách', username: `ms_${Date.now()}`, email: `ms_${Date.now()}@t.vn`, password: 'secret123', interests: ['sach'] })).body;
    const match = await mkPage(owner, { name: 'Nhà sách Trẻ', description: 'Sách hay, tác giả mới' });
    const withFriend = await mkPage(owner, { name: 'Tiệm hoa' });
    const followed = await mkPage(owner, { name: 'Sách đã theo dõi', description: 'Sách' });
    const mine = await mkPage(asUser(viewer), { name: 'Trang của tôi' });
    await api(friend).post('/api/friends/requests').send({ targetUserId: viewer.user.id }).then(async (r) => api(viewer).post(`/api/friends/requests/${r.body.request.id}/accept`));
    await api(friend).post(`/api/pages/${withFriend.id}/follow`);
    await api(viewer).post(`/api/pages/${followed.id}/follow`);
    const res = (await api(viewer).get('/api/pages/suggested?limit=50')).body.pages as { id: string; reasons: string[] }[];
    const ids = res.map((p) => p.id);
    expect(ids).toContain(match.id);
    for (const gone of [followed.id, mine.id]) expect(ids).not.toContain(gone);
    expect(res.find((p) => p.id === match.id)?.reasons).toEqual(['Cùng quan tâm: Sách']);
    expect(res.find((p) => p.id === withFriend.id)?.reasons).toEqual(['1 bạn bè đang theo dõi']);
  });

  it('gợi ý kết bạn thêm lý do: chung nhóm, cùng trang theo dõi, cùng nơi sống', async () => {
    const me = await signUp(app);
    const mate = await signUp(app);
    const fan = await signUp(app);
    const local = await signUp(app);
    const owner = await signUp(app);
    await api(me).patch('/api/users/me').send({ location: 'Huế' });
    await api(local).patch('/api/users/me').send({ location: 'huế' });
    const group = await mkGroup(owner);
    await addMember(group, owner, me);
    await addMember(group, owner, mate);
    const page = await mkPage(owner);
    await api(me).post(`/api/pages/${page.id}/follow`);
    await api(fan).post(`/api/pages/${page.id}/follow`);
    const list = (await api(me).get('/api/friends/suggestions?limit=30')).body.users as { id: string; suggestionReasons: string[] }[];
    expect(list.find((u) => u.id === mate.id)?.suggestionReasons).toEqual(['1 nhóm chung']);
    expect(list.find((u) => u.id === fan.id)?.suggestionReasons).toEqual(['1 trang cùng theo dõi']);
    expect(list.find((u) => u.id === local.id)?.suggestionReasons).toEqual(['Cùng sống ở Huế']);
    const ids = list.map((u) => u.id);
    expect(ids.indexOf(mate.id)).toBeLessThan(ids.indexOf(local.id));
  });
});

describe('Đánh giá trang', () => {
  it('đánh giá → điểm trung bình + số lượt + phân bố sao; đánh giá lại thì CẬP NHẬT (không thêm); xoá → tính lại; chủ trang được báo một lần', async () => {
    const owner = await signUp(app);
    const a = await signUp(app);
    const b = await signUp(app);
    const page = await mkPage(owner);
    const first = await api(a).post(`/api/pages/${page.id}/reviews`).send({ rating: 5, text: '  Rất tốt  ' });
    expect(first.body.review).toMatchObject({ rating: 5, text: 'Rất tốt', mine: true });
    expect(first.body.summary).toEqual({ ratingAvg: 5, ratingCount: 1 });
    await api(b).post(`/api/pages/${page.id}/reviews`).send({ rating: 2 });
    await api(a).post(`/api/pages/${page.id}/reviews`).send({ rating: 4, text: 'Sau khi dùng thử thì 4 sao' });
    const list = (await api(owner).get(`/api/pages/${page.id}/reviews`)).body;
    expect(list.summary).toEqual({ avg: 3, count: 2, histogram: [0, 1, 0, 1, 0] });
    expect(list.reviews).toHaveLength(2);
    expect(list.mine).toBeNull();
    expect((await api(a).get(`/api/pages/${page.id}/reviews`)).body.mine).toMatchObject({ rating: 4, text: 'Sau khi dùng thử thì 4 sao' });
    expect((await api(a).get(`/api/pages/${page.id}`)).body.page).toMatchObject({ ratingAvg: 3, ratingCount: 2 });
    const notes = (await api(owner).get('/api/notifications')).body.notifications as { content: string }[];
    expect(notes.filter((n) => /đã đánh giá \d sao/.test(n.content))).toHaveLength(2); // a và b, lần sửa của a không báo lại

    const removed = await api(a).delete(`/api/pages/${page.id}/reviews`);
    expect(removed.body.summary).toEqual({ ratingAvg: 2, ratingCount: 1 });
    await api(b).delete(`/api/pages/${page.id}/reviews`);
    expect((await api(owner).get(`/api/pages/${page.id}`)).body.page).toMatchObject({ ratingAvg: 0, ratingCount: 0 });
  });

  it('quản trị viên (kể cả chủ trang) không tự đánh giá; người bị chặn với chủ trang không đánh giá được; dữ liệu sai → 400; trang lạ → 404', async () => {
    const owner = await signUp(app);
    const admin = await signUp(app);
    const blocked = await signUp(app);
    const page = await mkPage(owner);
    await api(owner).post(`/api/pages/${page.id}/admins`).send({ userId: admin.id });
    expect((await api(owner).post(`/api/pages/${page.id}/reviews`).send({ rating: 5 })).status).toBe(403);
    expect((await api(admin).post(`/api/pages/${page.id}/reviews`).send({ rating: 5 })).status).toBe(403);
    await api(owner).post(`/api/users/${blocked.id}/block`);
    expect((await api(blocked).post(`/api/pages/${page.id}/reviews`).send({ rating: 5 })).status).toBe(403);
    const fan = await signUp(app);
    for (const body of [{}, { rating: 0 }, { rating: 6 }, { rating: 2.5 }, { rating: '5' }, { rating: 5, text: 'x'.repeat(1001) }]) expect((await api(fan).post(`/api/pages/${page.id}/reviews`).send(body)).status).toBe(400);
    expect((await api(fan).post(`/api/pages/${bogusId}/reviews`).send({ rating: 5 })).status).toBe(404);
    expect((await request(app).post(`/api/pages/${page.id}/reviews`).send({ rating: 5 })).status).toBe(401);
  });

  it('danh sách có phân trang (limit / skip); đánh giá của người đã bị xoá tài khoản bị bỏ qua', async () => {
    const owner = await signUp(app);
    const page = await mkPage(owner);
    const users = await Promise.all(Array.from({ length: 3 }, () => signUp(app)));
    for (const u of users) await api(u).post(`/api/pages/${page.id}/reviews`).send({ rating: 3 });
    expect((await api(owner).get(`/api/pages/${page.id}/reviews?limit=2`)).body.reviews).toHaveLength(2);
    expect((await api(owner).get(`/api/pages/${page.id}/reviews?limit=2&skip=2`)).body.reviews).toHaveLength(1);
    await mongoose.connection.collection('users').deleteOne({ _id: new mongoose.Types.ObjectId(users[0].id) });
    expect((await api(owner).get(`/api/pages/${page.id}/reviews`)).body.reviews).toHaveLength(2);
  });
});

describe('Thông tin liên hệ và nút kêu gọi hành động (CTA) của trang', () => {
  it('lưu điện thoại, email, giờ mở cửa, CTA; sửa từng phần; gỡ CTA bằng null; trang cũ không có CTA', async () => {
    const owner = await signUp(app);
    const fan = await signUp(app);
    const page = (await api(owner).post('/api/pages').send({ name: 'Tiệm bánh', phone: '0901 234 567', email: 'tiem@bakery.vn', hours: '8:00 – 21:00', cta: { label: 'shop', url: 'https://shop.example/banh' } })).body.page;
    expect(page).toMatchObject({ phone: '0901 234 567', email: 'tiem@bakery.vn', hours: '8:00 – 21:00', cta: { label: 'shop', url: 'https://shop.example/banh' } });
    expect((await api(fan).get(`/api/pages/${page.id}`)).body.page.cta).toEqual({ label: 'shop', url: 'https://shop.example/banh' });
    const edited = await api(owner).patch(`/api/pages/${page.id}`).send({ hours: '9:00 – 20:00' });
    expect(edited.body.page).toMatchObject({ hours: '9:00 – 20:00', phone: '0901 234 567', cta: { label: 'shop' } });
    expect((await api(owner).patch(`/api/pages/${page.id}`).send({ cta: null })).body.page.cta).toBeUndefined();
    expect((await mkPage(owner, { name: 'Trang không CTA' })) as unknown as { cta?: unknown }).not.toHaveProperty('cta');
  });

  it('kiểm tra: CTA cần địa chỉ http(s) và nhãn hợp lệ; số điện thoại / email sai → 400; chỉ quản trị viên sửa', async () => {
    const owner = await signUp(app);
    const fan = await signUp(app);
    const page = await mkPage(owner);
    const patch = (body: Record<string, unknown>) => api(owner).patch(`/api/pages/${page.id}`).send(body);
    expect((await patch({ cta: { label: 'shop', url: 'javascript:alert(1)' } })).status).toBe(400);
    expect((await patch({ cta: { label: 'shop', url: '' } })).status).toBe(400);
    expect((await patch({ cta: { label: 'hack', url: 'https://a.vn' } })).status).toBe(400);
    expect((await patch({ phone: 'abc' })).status).toBe(400);
    expect((await patch({ email: 'khong-phai-email' })).status).toBe(400);
    expect((await patch({ phone: '', email: '' })).status).toBe(200); // để trống = xoá
    expect((await api(fan).patch(`/api/pages/${page.id}`).send({ phone: '0901234567' })).status).toBe(403);
  });
});

describe('Xu hướng (/api/trending)', () => {
  it('đếm chủ đề và hashtag của bài công khai trong 48 giờ; bỏ bài riêng tư, bài nhóm, reel, bài quá cũ; kết quả được nhớ 60 giây', async () => {
    await PostModel.deleteMany({});
    resetTrendingCache();
    const a = await signUp(app);
    const b = await signUp(app);
    const post = (u: TestUser, content: string, extra: Record<string, unknown> = {}) => api(u).post('/api/posts').send({ content, ...extra });
    for (let i = 0; i < 3; i++) await post(a, `Thử màu son mới số ${i} #lamdep #son`);
    await post(b, 'Review sách hay #sach');
    await post(a, 'Màu son riêng tư #lamdep', { privacy: 'only_me' });
    await api(a).post('/api/reels').send({ video: '/uploads/v.mp4', caption: 'Reel #lamdep' });
    const g = await mkGroup(a);
    await api(a).post(`/api/groups/${g.id}/posts`).send({ content: 'Bài nhóm #lamdep' });
    const old = (await post(a, 'Bài cũ về chạy bộ #chaybo')).body.post;
    await PostModel.collection.updateOne({ _id: new mongoose.Types.ObjectId(old.id) }, { $set: { createdAt: new Date(Date.now() - 5 * 86_400_000) } });

    const res = (await api(b).get('/api/trending')).body;
    expect(res.topics[0]).toEqual({ id: 'lam-dep', label: 'Làm đẹp', count: 3 });
    expect(res.topics.find((t: { id: string }) => t.id === 'sach')).toMatchObject({ count: 1 });
    expect(res.topics.some((t: { id: string }) => t.id === 'the-thao')).toBe(false);
    expect(res.hashtags[0]).toEqual({ tag: 'lamdep', count: 3 });
    expect(res.hashtags.map((h: { tag: string }) => h.tag)).not.toContain('chaybo');

    await post(b, 'Thêm bài về game #game'); // vẫn trong thời gian nhớ → chưa thấy
    expect((await api(b).get('/api/trending')).body.topics.some((t: { id: string }) => t.id === 'game')).toBe(false);
    resetTrendingCache();
    expect((await api(b).get('/api/trending')).body.topics.some((t: { id: string }) => t.id === 'game')).toBe(true);
    expect((await request(app).get('/api/trending')).status).toBe(401);
  });

  it('chưa có bài nào → danh sách rỗng, không lỗi', async () => {
    await PostModel.deleteMany({});
    resetTrendingCache();
    const a = await signUp(app);
    expect((await api(a).get('/api/trending')).body).toEqual({ topics: [], hashtags: [] });
    resetTrendingCache();
  });
});

describe('Realtime bổ sung', () => {
  it('sửa thông tin nhóm → thành viên khác nhận group:updated (người sửa thì không)', async () => {
    const owner = await signUp(app);
    const member = await signUp(app);
    const outsider = await signUp(app);
    const group = await mkGroup(owner);
    await addMember(group, owner, member);
    const inbox = { owner: await listen(owner, ['group:updated']), member: await listen(member, ['group:updated']), outsider: await listen(outsider, ['group:updated']) };
    await api(owner).patch(`/api/groups/${group.id}`).send({ description: 'Mô tả mới' });
    await settle();
    expect(inbox.member['group:updated']).toEqual([{ groupId: group.id }]);
    expect(inbox.owner['group:updated']).toHaveLength(0);
    expect(inbox.outsider['group:updated']).toHaveLength(0);
  });

  it('theo dõi / bỏ theo dõi / đánh giá / sửa trang → chủ trang và quản trị viên nhận page:changed (người gây ra thì không)', async () => {
    const owner = await signUp(app);
    const admin = await signUp(app);
    const fan = await signUp(app);
    const page = await mkPage(owner);
    await api(owner).post(`/api/pages/${page.id}/admins`).send({ userId: admin.id });
    const inbox = { owner: await listen(owner, ['page:changed']), admin: await listen(admin, ['page:changed']), fan: await listen(fan, ['page:changed']) };
    await api(fan).post(`/api/pages/${page.id}/follow`);
    await api(fan).delete(`/api/pages/${page.id}/follow`);
    await api(fan).post(`/api/pages/${page.id}/reviews`).send({ rating: 5 });
    await api(fan).delete(`/api/pages/${page.id}/reviews`);
    await api(admin).patch(`/api/pages/${page.id}`).send({ hours: '24/7' });
    await settle();
    expect(inbox.owner['page:changed']).toHaveLength(5);
    expect(inbox.admin['page:changed']).toHaveLength(4); // trừ lần admin tự sửa
    expect(inbox.fan['page:changed']).toHaveLength(0);
    expect(inbox.owner['page:changed'][0]).toEqual({ pageId: page.id });
  });

  it('đánh dấu thông báo đã đọc → các tab khác của chính mình nhận notifications:read; người khác không', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const c = await signUp(app);
    await api(b).post('/api/friends/requests').send({ targetUserId: a.id });
    await api(c).post('/api/friends/requests').send({ targetUserId: a.id });
    const mine = await listen(a, ['notifications:read']);
    const other = await listen(b, ['notifications:read']);
    const first = (await api(a).get('/api/notifications')).body.notifications[0].id;
    await api(a).patch(`/api/notifications/${first}/read`);
    await api(a).patch('/api/notifications/read-all');
    await settle();
    expect(mine['notifications:read']).toEqual([{ id: first }, { all: true }]);
    expect(other['notifications:read']).toHaveLength(0);
  });

  it('thả cảm xúc bình luận → tác giả bình luận và chủ bài nhận comment:update (người thả thì không)', async () => {
    const owner = await signUp(app);
    const commenter = await signUp(app);
    const reactor = await signUp(app);
    const post = (await api(owner).post('/api/posts').send({ content: 'Bài viết' })).body.post;
    const comment = (await api(commenter).post('/api/comments').send({ postId: post.id, content: 'Bình luận hay' })).body.comment;
    const inbox = { owner: await listen(owner, ['comment:update']), commenter: await listen(commenter, ['comment:update']), reactor: await listen(reactor, ['comment:update']) };
    await api(reactor).post(`/api/comments/${comment.id}/react`).send({ type: 'love' });
    await settle();
    for (const who of [inbox.owner, inbox.commenter]) {
      const payload = who['comment:update'][0] as { postId: string; comment: { id: string; reactions?: { type: string }[] } };
      expect(payload).toMatchObject({ postId: post.id, comment: { id: comment.id } });
      expect(payload.comment.reactions?.[0].type).toBe('love');
    }
    expect(inbox.reactor['comment:update']).toHaveLength(0);
  });

  it('chủ bài tự thả cảm xúc bình luận của mình: không nhận lại sự kiện; bình luận bài đã xoá vẫn hoạt động', async () => {
    const owner = await signUp(app);
    const post = (await api(owner).post('/api/posts').send({ content: 'Bài viết' })).body.post;
    const comment = (await api(owner).post('/api/comments').send({ postId: post.id, content: 'Tự bình luận' })).body.comment;
    const inbox = await listen(owner, ['comment:update']);
    await api(owner).post(`/api/comments/${comment.id}/react`).send({ type: 'like' });
    await settle();
    expect(inbox['comment:update']).toHaveLength(0);
    await PostModel.deleteOne({ _id: post.id });
    expect((await api(owner).post(`/api/comments/${comment.id}/react`).send({ type: 'like' })).status).toBe(200);
  });
});

describe('Bạn bè ảnh hưởng gợi ý nhóm', () => {
  it('befriend helper vẫn hoạt động cùng các route mới (kiểm tra hồi quy)', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    await befriend(app, a, b);
    expect((await api(a).get('/api/groups/suggested')).status).toBe(200);
    expect((await api(a).get('/api/pages/suggested')).status).toBe(200);
  });
});
