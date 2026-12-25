import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, befriend, bogusId, TestUser } from './helpers';
import { GroupModel } from '../../server/models/Group';
import { GroupMemberModel } from '../../server/models/GroupMember';
import { ConversationModel } from '../../server/models/Conversation';
import { PostModel } from '../../server/models/Post';

// Các chức năng thêm của nhóm: mời bạn bè, cấm thành viên, tab Ảnh, hashtag (kèm lọc bài), thống kê, chat chung của nhóm.

let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

type G = { id: string; [k: string]: unknown };
const api = (u: TestUser) => as(app, u);

async function mkGroup(owner: TestUser, data: Record<string, unknown> = {}): Promise<G> {
  const res = await api(owner).post('/api/groups').send({ name: 'Nhóm thêm', ...data });
  return res.body.group;
}

/** Cho user vào nhóm: xin vào rồi chủ nhóm duyệt (role admin thì nâng quyền). */
async function addMember(g: G, owner: TestUser, user: TestUser, role: 'member' | 'admin' = 'member') {
  await api(user).post(`/api/groups/${g.id}/join`).send({ answers: [] });
  await api(owner).post(`/api/groups/${g.id}/members/${user.id}/approve`);
  if (role === 'admin') await api(owner).patch(`/api/groups/${g.id}/members/${user.id}`).send({ role: 'admin' });
}

async function membersCount(g: G) {
  return (await GroupModel.findById(g.id))?.membersCount;
}

async function statusOf(g: G, u: TestUser) {
  return (await GroupMemberModel.findOne({ group: g.id, user: u.id }))?.status;
}

async function notifTexts(u: TestUser) {
  const res = await api(u).get('/api/notifications');
  return (res.body.notifications as { content: string }[]).map((n) => n.content);
}

async function gpost(u: TestUser, g: G, data: Record<string, unknown> = {}) {
  return api(u).post(`/api/groups/${g.id}/posts`).send({ content: 'Bài trong nhóm', ...data });
}

describe('Mời bạn bè vào nhóm', () => {
  it('chỉ mời được bạn bè, bỏ qua người đã có trong nhóm, người được mời nhận thông báo', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    const member = await signUp(app);
    const stranger = await signUp(app);
    await befriend(app, owner, friend);
    await befriend(app, owner, member);
    const g = await mkGroup(owner);
    await addMember(g, owner, member);

    const notFriend = await api(owner).post(`/api/groups/${g.id}/invites`).send({ userIds: [friend.id, stranger.id] });
    expect(notFriend.status).toBe(400);
    expect(notFriend.body.error).toBe('Chỉ mời được bạn bè của bạn.');

    const res = await api(owner).post(`/api/groups/${g.id}/invites`).send({ userIds: [friend.id, member.id, friend.id] });
    expect(res.status).toBe(200);
    expect(res.body.invitedCount).toBe(1);
    expect(await statusOf(g, friend)).toBe('invited');
    expect((await notifTexts(friend)).some((t) => t.includes('đã mời bạn tham gia nhóm'))).toBe(true);

    // Mời lại người đã được mời: không tạo thêm
    const again = await api(owner).post(`/api/groups/${g.id}/invites`).send({ userIds: [friend.id] });
    expect(again.body.invitedCount).toBe(0);
  });

  it('không mời người có chặn nhau; người ngoài nhóm không mời được', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    const outsider = await signUp(app);
    await befriend(app, owner, friend);
    await befriend(app, outsider, friend);
    const g = await mkGroup(owner);
    await api(friend).post(`/api/users/${owner.id}/block`);
    // Chặn xong thì không còn là bạn → 400; dựng lại tình huống "bạn bè nhưng bị chặn" bằng cách mời người khác
    const blocked = await api(owner).post(`/api/groups/${g.id}/invites`).send({ userIds: [friend.id] });
    expect(blocked.status).toBe(400);

    const notMember = await api(outsider).post(`/api/groups/${g.id}/invites`).send({ userIds: [friend.id] });
    expect(notMember.status).toBe(403);
  });

  it('danh sách lời mời, đồng ý thì vào nhóm luôn (tăng số thành viên, báo người mời)', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    await befriend(app, owner, friend);
    const g = await mkGroup(owner, { privacy: 'private' });
    await api(owner).post(`/api/groups/${g.id}/invites`).send({ userIds: [friend.id] });

    const list = await api(friend).get('/api/groups/invites');
    expect(list.status).toBe(200);
    expect(list.body.invites).toHaveLength(1);
    expect(list.body.invites[0].group.id).toBe(g.id);
    expect(list.body.invites[0].group.myStatus).toBe('invited');
    expect(list.body.invites[0].invitedBy.id).toBe(owner.id);

    // Đã được mời thì không "xin vào" nữa
    const join = await api(friend).post(`/api/groups/${g.id}/join`).send({ answers: [] });
    expect(join.status).toBe(409);

    const before = await membersCount(g);
    const accept = await api(friend).post(`/api/groups/${g.id}/invites/accept`);
    expect(accept.status).toBe(200);
    expect(accept.body.group.myStatus).toBe('active');
    expect(await membersCount(g)).toBe((before ?? 0) + 1);
    expect((await notifTexts(owner)).some((t) => t.includes('đã nhận lời mời tham gia nhóm'))).toBe(true);
    expect((await api(friend).get('/api/groups/invites')).body.invites).toHaveLength(0);

    // Đồng ý lần nữa: không còn lời mời
    const twice = await api(friend).post(`/api/groups/${g.id}/invites/accept`);
    expect(twice.status).toBe(404);
  });

  it('từ chối lời mời; không có lời mời thì 404; nhóm đã xoá thì lời mời biến mất', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    await befriend(app, owner, friend);
    const g = await mkGroup(owner);
    const g2 = await mkGroup(owner);
    await api(owner).post(`/api/groups/${g.id}/invites`).send({ userIds: [friend.id] });
    await api(owner).post(`/api/groups/${g2.id}/invites`).send({ userIds: [friend.id] });

    expect((await api(friend).delete(`/api/groups/${g.id}/invites`)).status).toBe(200);
    expect(await statusOf(g, friend)).toBeUndefined();
    expect((await api(friend).delete(`/api/groups/${g.id}/invites`)).status).toBe(404);

    await GroupModel.deleteOne({ _id: g2.id }); // xoá thẳng nhóm, lời mời còn sót trong GroupMember
    expect((await api(friend).get('/api/groups/invites')).body.invites).toHaveLength(0);
  });

  it('lời mời không có người mời vẫn đồng ý được (không gửi thông báo)', async () => {
    const owner = await signUp(app);
    const user = await signUp(app);
    const g = await mkGroup(owner);
    await GroupMemberModel.create({ group: g.id, user: user.id, role: 'member', rank: 1, status: 'invited' });
    const list = await api(user).get('/api/groups/invites');
    expect(list.body.invites[0].invitedBy).toBeUndefined();
    const res = await api(user).post(`/api/groups/${g.id}/invites/accept`);
    expect(res.status).toBe(200);
    expect(res.body.group.myStatus).toBe('active');
  });

  it('người được mời rời nhóm thì 404 (chưa phải thành viên)', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    await befriend(app, owner, friend);
    const g = await mkGroup(owner);
    await api(owner).post(`/api/groups/${g.id}/invites`).send({ userIds: [friend.id] });
    expect((await api(friend).delete(`/api/groups/${g.id}/join`)).status).toBe(404);
  });
});

describe('Cấm thành viên', () => {
  it('cấm thành viên: bị đuổi, giảm số thành viên, xoá bài chờ duyệt, bỏ khỏi chat nhóm', async () => {
    const owner = await signUp(app);
    const member = await signUp(app);
    const g = await mkGroup(owner, { postApproval: true });
    await addMember(g, owner, member);
    await api(member).post(`/api/groups/${g.id}/chat`);
    await gpost(member, g, { content: 'Bài chờ duyệt' });
    expect(await PostModel.countDocuments({ group: g.id, author: member.id, groupStatus: 'pending' })).toBe(1);

    const before = await membersCount(g);
    const res = await api(owner).post(`/api/groups/${g.id}/bans/${member.id}`);
    expect(res.status).toBe(200);
    expect(await statusOf(g, member)).toBe('banned');
    expect(await membersCount(g)).toBe((before ?? 0) - 1);
    expect(await PostModel.countDocuments({ group: g.id, author: member.id, groupStatus: 'pending' })).toBe(0);
    const chat = await ConversationModel.findOne({ group: g.id });
    expect(chat?.participants.map(String)).not.toContain(member.id);

    // Bị cấm thì không xin vào, không rời được, cấm lại → 409
    const join = await api(member).post(`/api/groups/${g.id}/join`).send({ answers: [] });
    expect(join.status).toBe(403);
    expect(join.body.error).toBe('Bạn đã bị cấm tham gia nhóm này.');
    expect((await api(member).delete(`/api/groups/${g.id}/join`)).status).toBe(404);
    expect((await api(owner).post(`/api/groups/${g.id}/bans/${member.id}`)).status).toBe(409);

    // Nhóm đã cấm mình không hiện ở cả "Nhóm của tôi" lẫn "Khám phá"
    const discover = await api(member).get('/api/groups?scope=discover&limit=100');
    expect(discover.body.groups.map((x: { id: string }) => x.id)).not.toContain(g.id);
    const mine = await api(member).get('/api/groups?scope=mine');
    expect(mine.body.groups.map((x: { id: string }) => x.id)).not.toContain(g.id);
  });

  it('cấm người ngoài nhóm (chưa từng vào) cũng được, không đổi số thành viên', async () => {
    const owner = await signUp(app);
    const outsider = await signUp(app);
    const g = await mkGroup(owner);
    const before = await membersCount(g);
    expect((await api(owner).post(`/api/groups/${g.id}/bans/${outsider.id}`)).status).toBe(200);
    expect(await membersCount(g)).toBe(before);
  });

  it('cấm người đang được mời thì mời lại không được nữa', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    await befriend(app, owner, friend);
    const g = await mkGroup(owner);
    await api(owner).post(`/api/groups/${g.id}/invites`).send({ userIds: [friend.id] });
    await api(owner).post(`/api/groups/${g.id}/bans/${friend.id}`);
    expect(await statusOf(g, friend)).toBe('banned');
    const again = await api(owner).post(`/api/groups/${g.id}/invites`).send({ userIds: [friend.id] });
    expect(again.body.invitedCount).toBe(0);
  });

  it('không tự cấm mình, không cấm người không tồn tại, không cấm quản trị viên; thành viên thường không cấm được', async () => {
    const owner = await signUp(app);
    const admin = await signUp(app);
    const member = await signUp(app);
    const g = await mkGroup(owner);
    await addMember(g, owner, admin, 'admin');
    await addMember(g, owner, member);

    expect((await api(owner).post(`/api/groups/${g.id}/bans/${owner.id}`)).status).toBe(400);
    expect((await api(owner).post(`/api/groups/${g.id}/bans/${bogusId}`)).status).toBe(404);
    expect((await api(owner).post(`/api/groups/${g.id}/bans/${admin.id}`)).status).toBe(403);
    expect((await api(admin).post(`/api/groups/${g.id}/bans/${owner.id}`)).status).toBe(403);
    expect((await api(member).post(`/api/groups/${g.id}/bans/${admin.id}`)).status).toBe(403);
    expect((await api(member).get(`/api/groups/${g.id}/bans`)).status).toBe(403);
  });

  it('danh sách người bị cấm và bỏ cấm (bỏ cấm xong xin vào lại được)', async () => {
    const owner = await signUp(app);
    const member = await signUp(app);
    const g = await mkGroup(owner);
    await addMember(g, owner, member);
    await api(owner).post(`/api/groups/${g.id}/bans/${member.id}`);

    const list = await api(owner).get(`/api/groups/${g.id}/bans`);
    expect(list.status).toBe(200);
    expect(list.body.users.map((u: { id: string }) => u.id)).toEqual([member.id]);

    expect((await api(owner).delete(`/api/groups/${g.id}/bans/${member.id}`)).status).toBe(200);
    expect((await api(owner).delete(`/api/groups/${g.id}/bans/${member.id}`)).status).toBe(404);
    expect((await api(owner).get(`/api/groups/${g.id}/bans`)).body.users).toEqual([]);
    expect((await api(member).post(`/api/groups/${g.id}/join`).send({ answers: [] })).status).toBe(200);
  });
});

describe('Ảnh và hashtag của nhóm', () => {
  it('ảnh trong bài đã duyệt, mới nhất trước, bỏ ảnh của người mình chặn', async () => {
    const owner = await signUp(app);
    const member = await signUp(app);
    const blockedAuthor = await signUp(app);
    const g = await mkGroup(owner);
    await addMember(g, owner, member);
    await addMember(g, owner, blockedAuthor);
    await gpost(owner, g, { images: ['/uploads/a.jpg', '/uploads/b.jpg'] });
    await gpost(blockedAuthor, g, { images: ['/uploads/chan.jpg'] });
    await gpost(owner, g, { content: 'Không ảnh' });
    await api(member).post(`/api/users/${blockedAuthor.id}/block`);

    const res = await api(member).get(`/api/groups/${g.id}/photos`);
    expect(res.status).toBe(200);
    const urls = res.body.photos.map((p: { url: string }) => p.url);
    expect(urls).toEqual(['/uploads/a.jpg', '/uploads/b.jpg']);
    expect(res.body.photos[0].postId).toBeTruthy();
  });

  it('nhóm riêng tư: người ngoài không xem được ảnh, hashtag trả rỗng', async () => {
    const owner = await signUp(app);
    const outsider = await signUp(app);
    const g = await mkGroup(owner, { privacy: 'private' });
    await gpost(owner, g, { content: 'Chào #riengtu', images: ['/uploads/x.jpg'] });

    expect((await api(outsider).get(`/api/groups/${g.id}/photos`)).status).toBe(403);
    expect((await api(outsider).get(`/api/groups/${g.id}/hashtags`)).body.hashtags).toEqual([]);
    expect((await api(owner).get(`/api/groups/${g.id}/hashtags`)).body.hashtags).toEqual([{ tag: 'riengtu', count: 1 }]);
  });

  it('hashtag xếp theo số lần dùng; lọc bài theo hashtag (có hoặc không có dấu #)', async () => {
    const owner = await signUp(app);
    const g = await mkGroup(owner);
    const a = await gpost(owner, g, { content: 'Một #DuLich #anuong' });
    await gpost(owner, g, { content: 'Hai #dulich' });
    await gpost(owner, g, { content: 'Ba không có thẻ' });

    const tags = await api(owner).get(`/api/groups/${g.id}/hashtags`);
    expect(tags.body.hashtags).toEqual([
      { tag: 'dulich', count: 2 },
      { tag: 'anuong', count: 1 },
    ]);

    const byTag = await api(owner).get(`/api/groups/${g.id}/posts?hashtag=%23AnUong`);
    expect(byTag.status).toBe(200);
    expect(byTag.body.posts.map((p: { id: string }) => p.id)).toEqual([a.body.post.id]);
    const all = await api(owner).get(`/api/groups/${g.id}/posts?hashtag=`);
    expect(all.body.posts).toHaveLength(3);
  });
});

describe('Thống kê nhóm', () => {
  it('đủ 14 ngày, đếm thành viên mới, bài, bình luận và người đăng nhiều nhất', async () => {
    const owner = await signUp(app);
    const member = await signUp(app);
    const g = await mkGroup(owner);
    await addMember(g, owner, member);
    const p = await gpost(member, g);
    await gpost(member, g);
    await gpost(owner, g);
    await api(owner).post('/api/comments').send({ postId: p.body.post.id, content: 'Hay' });

    const res = await api(owner).get(`/api/groups/${g.id}/stats`);
    expect(res.status).toBe(200);
    expect(res.body.days).toBe(14);
    expect(res.body.totals).toEqual({ members: 2, newMembers: 2, posts: 3, comments: 1 });
    expect(res.body.postsByDay).toHaveLength(14);
    expect(res.body.newMembersByDay).toHaveLength(14);
    expect(res.body.commentsByDay.at(-1).count).toBe(1);
    expect(res.body.postsByDay.at(-1).count).toBe(3);
    expect(res.body.postsByDay[0].count).toBe(0);
    expect(res.body.topContributors[0]).toMatchObject({ user: { id: member.id }, posts: 2 });

    expect((await api(member).get(`/api/groups/${g.id}/stats`)).status).toBe(403);
  });

  it('bài cũ hơn 14 ngày không được tính vào biểu đồ', async () => {
    const owner = await signUp(app);
    const g = await mkGroup(owner);
    const old = await gpost(owner, g);
    await PostModel.collection.updateOne({ _id: (await PostModel.findById(old.body.post.id))!._id }, { $set: { createdAt: new Date(Date.now() - 30 * 86_400_000) } });
    const res = await api(owner).get(`/api/groups/${g.id}/stats`);
    expect(res.body.totals.posts).toBe(0);
  });
});

describe('Chat chung của nhóm', () => {
  it('lần đầu tạo chat với mọi thành viên, lần sau dùng lại và thêm người gọi', async () => {
    const owner = await signUp(app);
    const member = await signUp(app);
    const late = await signUp(app);
    const g = await mkGroup(owner, { name: 'Hội đọc sách' });
    await addMember(g, owner, member);

    const first = await api(member).post(`/api/groups/${g.id}/chat`);
    expect(first.status).toBe(200);
    expect(first.body.conversation.name).toBe('Hội đọc sách');
    expect(first.body.conversation.isGroup).toBe(true);
    const ids = first.body.conversation.participants.map((u: { id: string }) => u.id).sort();
    expect(ids).toEqual([owner.id, member.id].sort());

    // Người vào sau: chat đã có, bị bỏ ra (vd. rời rồi vào lại) thì mở chat sẽ được thêm lại
    await addMember(g, owner, late);
    await ConversationModel.updateOne({ group: g.id }, { $pull: { participants: late.id } });
    const again = await api(late).post(`/api/groups/${g.id}/chat`);
    expect(again.body.conversation.id).toBe(first.body.conversation.id);
    expect(again.body.conversation.participants.map((u: { id: string }) => u.id)).toContain(late.id);
    expect(await ConversationModel.countDocuments({ group: g.id })).toBe(1);
  });

  it('người ngoài không mở được; rời nhóm hoặc bị đuổi thì bị bỏ khỏi chat', async () => {
    const owner = await signUp(app);
    const leaver = await signUp(app);
    const kicked = await signUp(app);
    const outsider = await signUp(app);
    const g = await mkGroup(owner);
    await addMember(g, owner, leaver);
    await addMember(g, owner, kicked);
    await api(owner).post(`/api/groups/${g.id}/chat`);

    expect((await api(outsider).post(`/api/groups/${g.id}/chat`)).status).toBe(403);
    await api(leaver).delete(`/api/groups/${g.id}/join`);
    await api(owner).delete(`/api/groups/${g.id}/members/${kicked.id}`);
    const chat = await ConversationModel.findOne({ group: g.id });
    const ids = chat!.participants.map(String);
    expect(ids).toEqual([owner.id]);
  });
});
