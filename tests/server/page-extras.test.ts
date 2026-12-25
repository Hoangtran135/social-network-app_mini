import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import type { Express } from 'express';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, befriend, bogusId, TestUser } from './helpers';
import { PostModel } from '../../server/models/Post';
import { PageModel } from '../../server/models/Page';
import { ScheduledPostModel } from '../../server/models/ScheduledPost';
import { ConversationModel } from '../../server/models/Conversation';
import { MessageModel } from '../../server/models/Message';
import { GroupEventModel } from '../../server/models/GroupEvent';
import { publishDueScheduledPosts, startScheduledPostTimer } from '../../server/services/pagePosts';

// Các chức năng thêm của Trang: vai trò (biên tập viên, kiểm duyệt viên), nhắn tin cho trang, hẹn giờ đăng bài,
// sự kiện của trang, mời bạn bè theo dõi, thống kê bình luận theo ngày, và dọn dữ liệu khi xoá trang / nhóm.

let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

const api = (u: TestUser) => as(app, u);
type P = { id: string; [k: string]: unknown };
const HOUR = 3_600_000;
const inHours = (hours: number) => new Date(Date.now() + hours * HOUR).toISOString();

async function mkPage(owner: TestUser, data: Record<string, unknown> = {}): Promise<P> {
  const res = await api(owner).post('/api/pages').send({ name: 'Trang thêm', ...data });
  return res.body.page;
}
const giveRole = (owner: TestUser, p: P, u: TestUser, role?: string) => api(owner).post(`/api/pages/${p.id}/admins`).send({ userId: u.id, role });
const pageOf = async (u: TestUser, p: P) => (await api(u).get(`/api/pages/${p.id}`)).body.page;
async function notifTexts(u: TestUser) {
  const res = await api(u).get('/api/notifications');
  return (res.body.notifications as { content: string }[]).map((n) => n.content);
}

/** Trang có đủ đội: chủ trang, quản trị viên, biên tập viên, kiểm duyệt viên; và một người theo dõi. */
async function pageWithTeam() {
  const owner = await signUp(app);
  const admin = await signUp(app);
  const editor = await signUp(app);
  const moderator = await signUp(app);
  const fan = await signUp(app);
  const p = await mkPage(owner);
  await giveRole(owner, p, admin);
  await giveRole(owner, p, editor, 'editor');
  await giveRole(owner, p, moderator, 'moderator');
  await api(fan).post(`/api/pages/${p.id}/follow`);
  return { owner, admin, editor, moderator, fan, p };
}

describe('Vai trò quản lý trang', () => {
  it('giao vai trò biên tập viên / kiểm duyệt viên: myRole, danh sách đội, thông báo; trùng → 409; đổi vai trò thì chuyển hẳn', async () => {
    const { owner, editor, moderator, fan, p } = await pageWithTeam();
    expect((await pageOf(editor, p)).myRole).toBe('editor');
    expect((await pageOf(moderator, p)).myRole).toBe('moderator');
    expect((await pageOf(fan, p)).team).toBeUndefined();
    const team = (await pageOf(moderator, p)).team as { user: { id: string }; role: string }[];
    expect(team.map((t) => t.role)).toEqual(['owner', 'admin', 'editor', 'moderator']);
    expect((await notifTexts(editor)).some((t) => t.includes('vai trò biên tập viên'))).toBe(true);

    const again = await giveRole(owner, p, editor, 'editor');
    expect(again.status).toBe(409);
    expect(again.body.error).toBe('Người này đã là biên tập viên của trang.');

    const moved = await giveRole(owner, p, editor, 'moderator');
    expect(moved.status).toBe(200);
    const roles = (moved.body.page.team as { user: { id: string }; role: string }[]).filter((t) => t.user.id === editor.id).map((t) => t.role);
    expect(roles).toEqual(['moderator']);
  });

  it('không giao vai trò cho người có chặn nhau; người không phải chủ trang không giao được', async () => {
    const { owner, admin, p } = await pageWithTeam();
    const blocker = await signUp(app);
    await api(blocker).post(`/api/users/${owner.id}/block`);
    expect((await giveRole(owner, p, blocker, 'editor')).status).toBe(403);
    expect((await giveRole(admin, p, blocker, 'editor')).status).toBe(403);
    expect((await api(owner).post(`/api/pages/${p.id}/admins`).send({ userId: blocker.id, role: 'boss' })).status).toBe(400);
  });

  it('biên tập viên: đăng, ghim, xoá bài được; không sửa trang; kiểm duyệt viên: không đăng bài nhưng xem thống kê và xoá bình luận', async () => {
    const { editor, moderator, fan, p } = await pageWithTeam();
    const posted = await api(editor).post(`/api/pages/${p.id}/posts`).send({ content: 'Bài của biên tập viên' });
    expect(posted.status).toBe(200);
    const postId = posted.body.post.id;
    expect((await api(editor).post(`/api/pages/${p.id}/posts/${postId}/pin`)).status).toBe(200);
    expect((await api(editor).patch(`/api/pages/${p.id}`).send({ name: 'Đổi tên' })).status).toBe(403);

    expect((await api(moderator).post(`/api/pages/${p.id}/posts`).send({ content: 'Không được' })).status).toBe(403);
    expect((await api(moderator).get(`/api/pages/${p.id}/insights`)).status).toBe(200);
    expect((await api(fan).get(`/api/pages/${p.id}/insights`)).status).toBe(403);

    const comment = await api(fan).post('/api/comments').send({ postId, content: 'Bình luận của fan' });
    expect((await api(moderator).delete(`/api/comments/${comment.body.comment.id}`)).status).toBe(200);
    expect((await api(editor).delete(`/api/pages/${p.id}/posts/${postId}`)).status).toBe(200);
  });

  it('người có vai trò tự rời được; trang hiện trong "Trang của tôi" của biên tập viên', async () => {
    const { editor, moderator, p } = await pageWithTeam();
    const mine = await api(editor).get('/api/pages?scope=mine');
    expect(mine.body.pages.map((x: P) => x.id)).toContain(p.id);
    const discover = await api(moderator).get('/api/pages?scope=discover');
    expect(discover.body.pages.map((x: P) => x.id)).not.toContain(p.id);

    const left = await api(editor).delete(`/api/pages/${p.id}/admins/${editor.id}`);
    expect(left.status).toBe(200);
    expect((await pageOf(editor, p)).myRole).toBeNull();
    expect((await api(editor).delete(`/api/pages/${p.id}/admins/${editor.id}`)).status).toBe(404);
  });
});

describe('Nhắn tin cho trang', () => {
  it('người xem mở chat với trang: cả đội quản lý cùng ở trong; mở lại dùng chung; người quản lý không tự nhắn', async () => {
    const { owner, admin, editor, moderator, fan, p } = await pageWithTeam();
    const res = await api(fan).post(`/api/pages/${p.id}/message`);
    expect(res.status).toBe(200);
    const conversation = res.body.conversation;
    expect(conversation).toMatchObject({ isGroup: true, name: 'Trang thêm', customerId: fan.id, page: { id: p.id, name: 'Trang thêm' } });
    const ids = conversation.participants.map((u: { id: string }) => u.id).sort();
    expect(ids).toEqual([owner.id, admin.id, editor.id, moderator.id, fan.id].sort());

    const again = await api(fan).post(`/api/pages/${p.id}/message`);
    expect(again.body.conversation.id).toBe(conversation.id);
    const own = await api(editor).post(`/api/pages/${p.id}/message`);
    expect(own.status).toBe(400);

    // Người theo dõi nhắn → kiểm duyệt viên đọc được và trả lời được
    await api(fan).post(`/api/messages/conversations/${conversation.id}/messages`).send({ content: 'Shop còn hàng không?' });
    const read = await api(moderator).get(`/api/messages/conversations/${conversation.id}/messages`);
    expect(read.body.messages.map((m: { content: string }) => m.content)).toContain('Shop còn hàng không?');
    expect((await api(moderator).post(`/api/messages/conversations/${conversation.id}/messages`).send({ content: 'Còn ạ' })).status).toBe(200);
  });

  it('đội quản lý đổi thì thành viên cuộc trò chuyện đổi theo', async () => {
    const { owner, editor, fan, p } = await pageWithTeam();
    const newbie = await signUp(app);
    const { body } = await api(fan).post(`/api/pages/${p.id}/message`);
    await giveRole(owner, p, newbie, 'moderator');
    await api(owner).delete(`/api/pages/${p.id}/admins/${editor.id}`);
    const fresh = await ConversationModel.findById(body.conversation.id);
    const ids = fresh!.participants.map(String);
    expect(ids).toContain(newbie.id);
    expect(ids).not.toContain(editor.id);
    expect(ids).toContain(fan.id);
  });
});

describe('Hẹn giờ đăng bài', () => {
  it('biên tập viên hẹn giờ → danh sách; người ngoài không xem được; sai giờ / bài trống → 400', async () => {
    const { editor, fan, p } = await pageWithTeam();
    const res = await api(editor).post(`/api/pages/${p.id}/scheduled`).send({ content: 'Khuyến mãi cuối tuần', publishAt: inHours(2) });
    expect(res.status).toBe(201);
    expect(res.body.post).toMatchObject({ content: 'Khuyến mãi cuối tuần', images: [], hasPoll: false, author: { id: editor.id } });

    const list = await api(editor).get(`/api/pages/${p.id}/scheduled`);
    expect(list.body.posts).toHaveLength(1);
    expect((await api(fan).get(`/api/pages/${p.id}/scheduled`)).status).toBe(403);
    // Bài hẹn giờ chưa hiện ở trang
    expect((await api(fan).get(`/api/pages/${p.id}/posts`)).body.posts).toHaveLength(0);

    const tooSoon = await api(editor).post(`/api/pages/${p.id}/scheduled`).send({ content: 'x', publishAt: inHours(0.01) });
    expect(tooSoon.body.error).toBe('Hãy hẹn giờ đăng sau ít nhất 5 phút nữa.');
    const tooLate = await api(editor).post(`/api/pages/${p.id}/scheduled`).send({ content: 'x', publishAt: inHours(24 * 31) });
    expect(tooLate.body.error).toBe('Chỉ hẹn giờ đăng trong vòng 30 ngày.');
    expect((await api(editor).post(`/api/pages/${p.id}/scheduled`).send({ content: '', publishAt: inHours(2) })).status).toBe(400);
    expect((await api(editor).post(`/api/pages/${p.id}/scheduled`).send({ content: 'x', publishAt: 'ngày mai' })).status).toBe(400);
  });

  it('đăng ngay: bài hiện ở trang, người hẹn nhận thông báo; huỷ bài hẹn giờ; bài không có → 404', async () => {
    const { editor, fan, p } = await pageWithTeam();
    const a = await api(editor).post(`/api/pages/${p.id}/scheduled`).send({ content: 'Đăng ngay nhé #sale', publishAt: inHours(3) });
    const b = await api(editor).post(`/api/pages/${p.id}/scheduled`).send({ content: 'Sẽ huỷ', images: ['/uploads/a.jpg'], publishAt: inHours(4) });

    const published = await api(editor).post(`/api/pages/${p.id}/scheduled/${a.body.post.id}/publish`);
    expect(published.status).toBe(200);
    expect(published.body.post).toMatchObject({ content: 'Đăng ngay nhé #sale', pageId: p.id, hashtags: ['sale'] });
    expect((await api(fan).get(`/api/pages/${p.id}/posts`)).body.posts).toHaveLength(1);
    expect((await notifTexts(editor)).some((t) => t.includes('Bài hẹn giờ của bạn trên trang'))).toBe(true);
    expect((await api(editor).post(`/api/pages/${p.id}/scheduled/${a.body.post.id}/publish`)).status).toBe(404);

    expect((await api(editor).delete(`/api/pages/${p.id}/scheduled/${b.body.post.id}`)).status).toBe(200);
    expect((await api(editor).delete(`/api/pages/${p.id}/scheduled/${b.body.post.id}`)).status).toBe(404);
    expect((await api(editor).get(`/api/pages/${p.id}/scheduled`)).body.posts).toEqual([]);
  });

  it('đến giờ thì tự đăng (khi có người mở trang); trang đã bị xoá thì bỏ bài hẹn giờ', async () => {
    const { owner, editor, fan, p } = await pageWithTeam();
    const s = await api(editor).post(`/api/pages/${p.id}/scheduled`).send({ content: 'Đến giờ rồi', publishAt: inHours(1) });
    await ScheduledPostModel.updateOne({ _id: s.body.post.id }, { publishAt: new Date(Date.now() - 1000) });
    const posts = await api(fan).get(`/api/pages/${p.id}/posts`);
    expect(posts.body.posts.map((x: { content: string }) => x.content)).toEqual(['Đến giờ rồi']);
    expect(await ScheduledPostModel.countDocuments({ page: p.id })).toBe(0);

    // Trang không còn: bài hẹn giờ bị bỏ, không đăng gì
    const orphan = await mkPage(owner);
    await ScheduledPostModel.create({ page: orphan.id, author: owner.id, fields: { content: 'mồ côi' }, publishAt: new Date(Date.now() - 1000) });
    await PageModel.deleteOne({ _id: orphan.id });
    expect(await publishDueScheduledPosts()).toBe(0);
    expect(await ScheduledPostModel.countDocuments({ page: orphan.id })).toBe(0);
    expect(await PostModel.countDocuments({ content: 'mồ côi' })).toBe(0);
  });

  it('vòng kiểm tra mỗi phút: đăng bài đến giờ; lỗi một lượt thì ghi log, không làm sập server', async () => {
    const { editor, p } = await pageWithTeam();
    const captured: (() => Promise<void>)[] = [];
    const spy = vi.spyOn(global, 'setInterval').mockImplementation(((fn: () => Promise<void>) => {
      captured.push(fn);
      return 0 as unknown as NodeJS.Timeout;
    }) as typeof setInterval);
    startScheduledPostTimer();
    spy.mockRestore();
    expect(captured).toHaveLength(1);

    await ScheduledPostModel.create({ page: p.id, author: editor.id, fields: { content: 'Qua vòng hẹn giờ' }, publishAt: new Date(Date.now() - 1000) });
    await captured[0]();
    expect(await PostModel.countDocuments({ content: 'Qua vòng hẹn giờ' })).toBe(1);

    const errorLog = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const find = vi.spyOn(ScheduledPostModel, 'find').mockImplementationOnce(() => {
      throw new Error('mất kết nối');
    });
    await captured[0]();
    expect(errorLog).toHaveBeenCalledWith('Lỗi khi đăng bài hẹn giờ:', expect.any(Error));
    find.mockRestore();
    errorLog.mockRestore();
  });
});

describe('Sự kiện của trang', () => {
  it('biên tập viên tạo; ai cũng xem và bấm tham gia; người ngoài không tạo / xoá được; sai giờ → 400', async () => {
    const { editor, fan, p } = await pageWithTeam();
    const stranger = await signUp(app);
    const created = await api(editor).post(`/api/pages/${p.id}/events`).send({ title: 'Mở bán', startsAt: inHours(24), location: 'Hà Nội' });
    expect(created.status).toBe(201);
    expect(created.body.event).toMatchObject({ title: 'Mở bán', pageId: p.id, goingCount: 0, myStatus: null, ended: false });
    const eventId = created.body.event.id;

    const list = await api(stranger).get(`/api/pages/${p.id}/events`);
    expect(list.body.events.map((e: { id: string }) => e.id)).toEqual([eventId]);
    const going = await api(stranger).post(`/api/pages/${p.id}/events/${eventId}/rsvp`).send({ status: 'going' });
    expect(going.body.event).toMatchObject({ goingCount: 1, myStatus: 'going' });

    expect((await api(fan).post(`/api/pages/${p.id}/events`).send({ title: 'Không được', startsAt: inHours(24) })).status).toBe(403);
    expect((await api(editor).post(`/api/pages/${p.id}/events`).send({ title: 'Quá khứ', startsAt: inHours(-1) })).status).toBe(400);
    const badEnd = await api(editor).post(`/api/pages/${p.id}/events`).send({ title: 'Sai giờ', startsAt: inHours(5), endsAt: inHours(4) });
    expect(badEnd.body.error).toBe('Thời gian kết thúc phải sau thời gian bắt đầu.');

    expect((await api(fan).delete(`/api/pages/${p.id}/events/${eventId}`)).status).toBe(403);
    expect((await api(editor).delete(`/api/pages/${p.id}/events/${eventId}`)).status).toBe(200);
    expect((await api(editor).delete(`/api/pages/${p.id}/events/${eventId}`)).status).toBe(404);
    expect((await api(fan).post(`/api/pages/${p.id}/events/${bogusId}/rsvp`).send({ status: 'going' })).status).toBe(404);
  });

  it('sự kiện đã qua: nằm ở ?scope=past, không bấm tham gia được nữa; người tạo tự xoá được dù đã mất vai trò', async () => {
    const { owner, editor, fan, p } = await pageWithTeam();
    const past = await GroupEventModel.create({ page: p.id, creator: editor.id, title: 'Đã xong', startsAt: new Date(Date.now() - 5 * HOUR) });
    expect((await api(fan).get(`/api/pages/${p.id}/events`)).body.events).toEqual([]);
    const pastList = await api(fan).get(`/api/pages/${p.id}/events?scope=past`);
    expect(pastList.body.events[0]).toMatchObject({ title: 'Đã xong', ended: true });
    expect((await api(fan).post(`/api/pages/${p.id}/events/${past.id}/rsvp`).send({ status: 'interested' })).status).toBe(400);

    await api(owner).delete(`/api/pages/${p.id}/admins/${editor.id}`);
    expect((await api(editor).delete(`/api/pages/${p.id}/events/${past.id}`)).status).toBe(200);
  });
});

describe('Mời bạn bè theo dõi trang', () => {
  it('người theo dõi mời bạn bè: gửi thông báo; mời lại trong 7 ngày không gửi nữa; bỏ người đã theo dõi / trong đội', async () => {
    const { editor, fan, p } = await pageWithTeam();
    const friend = await signUp(app);
    const follower = await signUp(app);
    await befriend(app, fan, friend);
    await befriend(app, fan, follower);
    await befriend(app, fan, editor);
    await api(follower).post(`/api/pages/${p.id}/follow`);

    const res = await api(fan).post(`/api/pages/${p.id}/invites`).send({ userIds: [friend.id, follower.id, editor.id] });
    expect(res.status).toBe(200);
    expect(res.body.invitedCount).toBe(1);
    expect((await notifTexts(friend)).some((t) => t.includes('đã mời bạn theo dõi trang'))).toBe(true);
    expect((await api(fan).post(`/api/pages/${p.id}/invites`).send({ userIds: [friend.id] })).body.invitedCount).toBe(0);
  });

  it('chỉ mời bạn bè; chưa theo dõi (và không quản lý trang) thì không mời được; người quản lý mời được', async () => {
    const { owner, p } = await pageWithTeam();
    const outsider = await signUp(app);
    const friend = await signUp(app);
    const stranger = await signUp(app);
    await befriend(app, outsider, friend);
    await befriend(app, owner, friend);
    expect((await api(outsider).post(`/api/pages/${p.id}/invites`).send({ userIds: [friend.id] })).status).toBe(403);
    expect((await api(owner).post(`/api/pages/${p.id}/invites`).send({ userIds: [stranger.id] })).status).toBe(400);
    expect((await api(owner).post(`/api/pages/${p.id}/invites`).send({ userIds: [friend.id] })).body.invitedCount).toBe(1);
  });
});

describe('Thống kê và dọn dữ liệu', () => {
  it('thống kê có bình luận mới theo từng ngày (14 ngày)', async () => {
    const { editor, fan, p } = await pageWithTeam();
    const post = await api(editor).post(`/api/pages/${p.id}/posts`).send({ content: 'Có bình luận' });
    await api(fan).post('/api/comments').send({ postId: post.body.post.id, content: 'Hay quá' });
    const res = await api(editor).get(`/api/pages/${p.id}/insights`);
    expect(res.body.comments).toHaveLength(14);
    expect(res.body.comments.at(-1).count).toBe(1);
    expect(res.body.followers.at(-1).count).toBe(1);
  });

  it('xoá trang thì xoá luôn bài hẹn giờ, tin nhắn với trang, sự kiện; xoá nhóm thì xoá chat chung của nhóm', async () => {
    const { owner, editor, fan, p } = await pageWithTeam();
    await api(editor).post(`/api/pages/${p.id}/scheduled`).send({ content: 'Sẽ mất', publishAt: inHours(2) });
    await api(editor).post(`/api/pages/${p.id}/events`).send({ title: 'Sẽ mất', startsAt: inHours(24) });
    const chat = await api(fan).post(`/api/pages/${p.id}/message`);
    await api(fan).post(`/api/messages/conversations/${chat.body.conversation.id}/messages`).send({ content: 'Xin chào trang' });

    expect((await api(owner).delete(`/api/pages/${p.id}`)).status).toBe(200);
    expect(await ScheduledPostModel.countDocuments({ page: p.id })).toBe(0);
    expect(await GroupEventModel.countDocuments({ page: p.id })).toBe(0);
    expect(await ConversationModel.countDocuments({ page: p.id })).toBe(0);
    expect(await MessageModel.countDocuments({ conversation: chat.body.conversation.id })).toBe(0);

    const group = (await api(owner).post('/api/groups').send({ name: 'Nhóm sẽ xoá' })).body.group;
    await api(owner).post(`/api/groups/${group.id}/chat`);
    expect(await ConversationModel.countDocuments({ group: group.id })).toBe(1);
    await api(owner).delete(`/api/groups/${group.id}`);
    expect(await ConversationModel.countDocuments({ group: group.id })).toBe(0);
  });
});

describe('Quy tắc vai trò với trang cũ (chưa có trường biên tập viên / kiểm duyệt viên)', () => {
  it('pageRoleOf và pageTeamIds vẫn đúng khi thiếu các mảng vai trò', async () => {
    const { pageRoleOf, pageTeamIds } = await import('../../server/rules/pageRules');
    const oldPage = { owner: 'u1' };
    expect(pageRoleOf(oldPage, 'u1')).toBe('owner');
    expect(pageRoleOf(oldPage, 'u2')).toBeNull();
    expect(pageTeamIds(oldPage)).toEqual(['u1']);
  });
});
