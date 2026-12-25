import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import mongoose from 'mongoose';
import type { Express } from 'express';
import { buildApp, connectTestDb, disconnectTestDb, signUp, signUpWithProfile, as, befriend, TestUser } from './helpers';
import { classifyText, topicsFor, topicLabel, topicIdByLabel, TOPIC_LIST } from '../../server/utils/topics';
import { TOPICS as CLIENT_TOPICS } from '../../src/utils/topics';
import { getInterestProfile } from '../../server/recommend';
import { shuffleValue } from '../../server/recommend/posts';
import { PostModel } from '../../server/models/Post';
import { UserModel } from '../../server/models/User';

// Gán nhãn chủ đề cho bài, câu hỏi lúc đăng ký (sở thích), bảng tin "Dành cho bạn" và gợi ý kết bạn theo điểm chung.

let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

const api = (u: Pick<TestUser, 'token'>) => as(app, u);
const post = async (u: TestUser, content: string, extra: Record<string, unknown> = {}) => (await api(u).post('/api/posts').send({ content, ...extra })).body.post as { id: string; topics: string[] };
const recommended = async (u: Pick<TestUser, 'token'>, q = '?limit=100') => (await api(u).get(`/api/posts/recommended${q}`)).body as { posts: { id: string; topics: string[]; matchedTopics: string[]; content: string; feedSource: string; why: string[] }[]; hasMore: boolean };
/** Trả lời câu hỏi làm quen như trang /welcome: PATCH /api/users/me. */
const answerWelcome = (u: TestUser, answers: Record<string, unknown>) => api(u).patch('/api/users/me').send(answers);

describe('Bộ gán nhãn tự động (classifyText)', () => {
  it('nhận đúng chủ đề theo từ khoá có dấu và không dấu', () => {
    expect(classifyText('Routine chăm da tối giản: kem chống nắng và dưỡng ẩm mỗi ngày')).toEqual(['lam-dep']);
    expect(classifyText('lam dep da mat va skincare moi ngay')).toEqual(['lam-dep']);
    expect(classifyText('Chuyến đi Đà Lạt cuối tuần, săn mây từ 4 giờ sáng')).toEqual(['du-lich']);
    expect(classifyText('Mèo nhà mình rất hay ngủ')).toEqual(['thu-cung']);
  });

  it('từ khoá có dấu phải đúng dấu: "trong", "cho", "phím" không bị nhận nhầm', () => {
    expect(classifyText('hôm nay mình đi chợ mua cho nhà 3 cân thịt, trong túi còn đủ tiền')).toEqual([]);
    expect(classifyText('Bàn phím cơ mới, gõ rất sướng')).not.toContain('phim-anh');
  });

  it('chỉ khớp nguyên từ (không nằm giữa chữ khác); hashtag trùng tên chủ đề được ưu tiên', () => {
    expect(classifyText('Anh ấy bán bánh mì ngon')).toContain('am-thuc');
    expect(classifyText('chuyen trong rung')).toEqual([]);
    expect(classifyText('Hôm nay vui quá #phimảnh')).toEqual(['phim-anh']);
    expect(classifyText('Hôm nay vui quá #lamdep')).toEqual(['lam-dep']);
  });

  it('nhiều chủ đề: lấy tối đa `max` chủ đề điểm cao nhất; nội dung rỗng → rỗng', () => {
    const text = 'Review sách công nghệ: đọc sách về lập trình, tác giả viết hay, laptop mới của mình chạy mượt';
    expect(classifyText(text, 1)).toHaveLength(1);
    expect(classifyText(text, 2).sort()).toEqual(['cong-nghe', 'sach']);
    expect(classifyText('')).toEqual([]);
  });

  it('topicsFor: người đăng chọn thì dùng (bỏ trùng), không chọn thì tự gán', () => {
    expect(topicsFor('Mèo nhà mình rất hay ngủ', ['game', 'game'])).toEqual(['game']);
    expect(topicsFor('Mèo nhà mình rất hay ngủ', [])).toEqual(['thu-cung']);
    expect(topicsFor(undefined)).toEqual([]);
  });

  it('nhãn / id: topicLabel, topicIdByLabel (không phân biệt hoa thường), id lạ giữ nguyên', () => {
    expect(topicLabel('lam-dep')).toBe('Làm đẹp');
    expect(topicLabel('khong-co')).toBe('khong-co');
    expect(topicIdByLabel('làm đẹp')).toBe('lam-dep');
    expect(topicIdByLabel('xyz')).toBeUndefined();
  });

  it('danh sách chủ đề của server và của giao diện khớp nhau (id + nhãn)', () => {
    expect(CLIENT_TOPICS.map((t) => [t.id, t.label])).toEqual(TOPIC_LIST.map((t) => [t.id, t.label]));
  });
});

describe('Câu hỏi làm quen sau khi đăng ký (sở thích, mục đích, nơi sống)', () => {
  it('lưu sở thích / mục đích / nơi sống, bỏ trùng, trả về trong /auth/me', async () => {
    const u = await signUp(app);
    const res = await answerWelcome(u, { interests: ['lam-dep', 'du-lich', 'lam-dep'], purposes: ['make-friends', 'learn', 'learn'], location: '  Hà Nội ' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ interests: ['lam-dep', 'du-lich'], purposes: ['make-friends', 'learn'], location: 'Hà Nội' });
    const me = await api(u).get('/api/auth/me');
    expect(me.body.user.interests).toEqual(['lam-dep', 'du-lich']);
  });

  it('các câu hỏi đều không bắt buộc: tài khoản mới chưa có sở thích, mục đích', async () => {
    const u = await signUp(app);
    expect((await api(u).get('/api/auth/me')).body.user).toMatchObject({ interests: [], purposes: [] });
  });

  it('chủ đề / mục đích không hợp lệ hoặc quá nhiều → 400', async () => {
    const u = await signUp(app);
    expect((await answerWelcome(u, { interests: ['khong-co'] })).status).toBe(400);
    expect((await answerWelcome(u, { purposes: ['hack'] })).status).toBe(400);
    expect((await answerWelcome(u, { interests: TOPIC_LIST.slice(0, 9).map((t) => t.id) })).status).toBe(400);
  });

  it('sửa sở thích trong hồ sơ; không lộ sở thích của người khác', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const res = await api(a).patch('/api/users/me').send({ interests: ['game', 'sach'] });
    expect(res.body.user.interests).toEqual(['game', 'sach']);
    expect((await api(b).get(`/api/users/${a.id}`)).body.user.interests).toBeUndefined();
    expect((await api(a).patch('/api/users/me').send({ interests: ['bay-gio'] })).status).toBe(400);
  });
});

describe('Gán nhãn khi đăng / sửa bài', () => {
  it('tự gán nhãn theo nội dung; người đăng tự chọn thì dùng nhãn đã chọn', async () => {
    const a = await signUp(app);
    expect((await post(a, 'Mới thử màu son tông cam đất, hợp với da ngăm')).topics).toEqual(['lam-dep']);
    expect((await post(a, 'Mới thử màu son tông cam đất', { topics: ['game', 'sach'] })).topics).toEqual(['game', 'sach']);
    expect((await post(a, 'Xin chào mọi người')).topics).toEqual([]);
    expect((await api(a).post('/api/posts').send({ content: 'x', topics: ['a', 'b'] })).status).toBe(400);
    expect((await api(a).post('/api/posts').send({ content: 'x', topics: ['game', 'sach', 'am-nhac', 'phim-anh'] })).status).toBe(400);
  });

  it('sửa nội dung → gán nhãn lại; sửa không đổi nội dung → giữ nhãn; chọn nhãn khi sửa được; danh sách nhãn rỗng bị bỏ qua', async () => {
    const a = await signUp(app);
    const p = await post(a, 'Thử màu son mới hôm nay');
    expect(p.topics).toEqual(['lam-dep']);
    const edited = await api(a).patch(`/api/posts/${p.id}`).send({ content: 'Chuyến đi biển cuối tuần, bãi biển đẹp lắm' });
    expect(edited.body.post.topics).toEqual(['du-lich']);
    const privacyOnly = await api(a).patch(`/api/posts/${p.id}`).send({ privacy: 'friends', topics: [] });
    expect(privacyOnly.body.post.topics).toEqual(['du-lich']);
    const picked = await api(a).patch(`/api/posts/${p.id}`).send({ topics: ['hoc-tap'] });
    expect(picked.body.post.topics).toEqual(['hoc-tap']);
  });

  it('bài chia sẻ giữ nhãn bài gốc; reel, bài của trang, bài trong nhóm cũng được gán nhãn', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const original = await post(a, 'Review sách mới đọc: tác giả viết rất hay');
    const shared = await api(b).post(`/api/posts/${original.id}/share`).send({});
    expect(shared.body.post.topics).toEqual(['sach']);

    const reel = await api(a).post('/api/reels').send({ video: '/uploads/v.mp4', caption: 'Dắt cún đi dạo #thúcưng' });
    expect(reel.body.reel.topics).toEqual(['thu-cung']);
    const page = (await api(a).post('/api/pages').send({ name: 'Trang thử' })).body.page;
    const pagePost = await api(a).post(`/api/pages/${page.id}/posts`).send({ content: 'Khuyến mãi bánh ngọt, cà phê tuần này' });
    expect(pagePost.body.post.topics).toEqual(['am-thuc']);
    const group = (await api(a).post('/api/groups').send({ name: 'Nhóm chạy bộ' })).body.group;
    const groupPost = await api(a).post(`/api/groups/${group.id}/posts`).send({ content: 'Sáng nay chạy bộ 5km, pace khá ổn' });
    expect(groupPost.body.post.topics).toEqual(['the-thao']);
  });
});

describe('Hồ sơ sở thích (getInterestProfile)', () => {
  it('cộng điểm từ chủ đề đã chọn, bài đã thả cảm xúc, bình luận và bài tự đăng', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    const beauty = await post(b, 'Routine chăm da mỗi ngày, kem chống nắng rất quan trọng');
    const travel = await post(b, 'Chuyến đi biển cuối tuần, bãi biển tuyệt đẹp');
    const game = await post(a, 'Leo rank game cả đêm');
    await api(a).post(`/api/posts/${beauty.id}/react`).send({ type: 'like' });
    await api(a).post('/api/comments').send({ postId: travel.id, content: 'Đẹp quá' });
    const profile = await getInterestProfile(a.id, ['sach']);
    expect(profile.get('sach')).toBe(3); // đã chọn
    expect(profile.get('lam-dep')).toBeCloseTo(1, 2); // thích 1 bài (bài mới nên gần như chưa giảm)
    expect(profile.get('du-lich')).toBeCloseTo(2, 2); // bình luận 1 bài
    expect(profile.get('game')).toBeCloseTo(1.5, 2); // tự đăng 1 bài
    expect(game.topics).toEqual(['game']);
  });

  it('người mới chưa có hoạt động → hồ sơ rỗng (hoặc chỉ có chủ đề đã chọn)', async () => {
    const a = await signUp(app);
    expect((await getInterestProfile(a.id)).size).toBe(0);
  });
});

describe('Bảng tin trang chủ (/api/posts/recommended)', () => {
  it('bài trùng sở thích đã chọn được đẩy lên đầu dù cũ hơn; kèm matchedTopics', async () => {
    const author = await signUp(app);
    const viewer = await signUpWithProfile(app, { interests: ['lam-dep'] });
    const beauty = await post(author, 'Mẹo trang điểm đi làm trong 5 phút, kem lót và son dưỡng');
    for (let i = 0; i < 4; i++) await post(author, `Hôm nay trời đẹp quá ${i}`); // 4 bài mới hơn, không có nhãn
    const { posts } = await recommended({ token: viewer.token });
    const rank = (id: string) => posts.findIndex((p) => p.id === id);
    const newer = posts.filter((p) => p.content.startsWith('Hôm nay trời đẹp quá'));
    expect(posts[rank(beauty.id)]).toMatchObject({ matchedTopics: ['lam-dep'] });
    expect(newer.length).toBe(4);
    for (const p of newer) {
      expect(rank(beauty.id)).toBeLessThan(rank(p.id));
      expect(p.matchedTopics).toEqual([]);
    }
  });

  it('bảng tin trộn cả bài của chính người xem (lý do "Bài của bạn") cùng bài người khác', async () => {
    const author = await signUp(app);
    const viewer = await signUpWithProfile(app, { interests: ['lam-dep'] });
    const mine = await post(viewer, 'Mẹo trang điểm nhẹ nhàng đi học, kem chống nắng và son dưỡng');
    const theirs = await post(author, 'Chia sẻ cách chọn son dưỡng và kem lót cho da dầu');
    const { posts } = await recommended({ token: viewer.token }, '?limit=100');
    const ids = posts.map((p) => p.id);
    expect(ids).toContain(theirs.id);
    expect(ids).toContain(mine.id);
    expect(posts.find((p) => p.id === mine.id)!.why[0]).toBe('Bài của bạn');
  });

  it('shuffleValue: số ngẫu nhiên 0..1, giữ nguyên trong cùng một giờ, đổi khi sang giờ khác', () => {
    const hour = 60 * 60 * 1000;
    const start = Date.UTC(2026, 11, 25, 8, 0, 0);
    const values = Array.from({ length: 50 }, (_, i) => shuffleValue('viewer', `post${i}`, start));
    for (const value of values) {
      expect(value).toBeGreaterThanOrEqual(0);
      expect(value).toBeLessThanOrEqual(1);
    }
    expect(new Set(values).size).toBeGreaterThan(40); // các bài nhận số khác nhau
    expect(shuffleValue('viewer', 'post1', start + 59 * 60 * 1000)).toBe(values[1]); // cùng giờ → như cũ
    const nextHour = Array.from({ length: 50 }, (_, i) => shuffleValue('viewer', `post${i}`, start + hour));
    expect(nextHour).not.toEqual(values); // sang giờ khác → thứ tự ngẫu nhiên đổi
    expect(shuffleValue('nguoi-khac', 'post1', start)).not.toBe(values[1]); // mỗi người xem một kiểu trộn
  });

  it('hay thích bài chủ đề nào thì chủ đề đó được ưu tiên (học từ hành vi, không cần chọn lúc đăng ký)', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const liked1 = await post(author, 'Mèo nhà mình rất đáng yêu');
    const liked2 = await post(author, 'Dắt cún đi dạo buổi sáng');
    await api(viewer).post(`/api/posts/${liked1.id}/react`).send({ type: 'love' });
    await api(viewer).post(`/api/posts/${liked2.id}/react`).send({ type: 'like' });
    const pet = await post(author, 'Bé mèo mới nhà mình vừa biết leo cây');
    const other = await post(author, 'Tối nay mưa to quá');
    const ids = (await recommended(viewer)).posts.map((p) => p.id);
    expect(ids.indexOf(pet.id)).toBeLessThan(ids.indexOf(other.id));
  });

  it('chưa có sở thích → xếp theo độ mới + quan hệ (bạn bè lên trước)', async () => {
    const friend = await signUp(app);
    const stranger = await signUp(app);
    const viewer = await signUp(app);
    await befriend(app, viewer, friend);
    const friendPost = await post(friend, 'Bài của bạn');
    const strangerPost = await post(stranger, 'Bài của người lạ');
    const ids = (await recommended(viewer)).posts.map((p) => p.id);
    expect(ids.indexOf(friendPost.id)).toBeLessThan(ids.indexOf(strangerPost.id));
  });

  it('hệ thống có hơn 300 bài mới của người lạ → bài cũ hơn của bạn bè và người đang theo dõi vẫn có trên bảng tin', async () => {
    const friend = await signUp(app);
    const followed = await signUp(app);
    const stranger = await signUp(app);
    const viewer = await signUp(app);
    await befriend(app, viewer, friend);
    await api(viewer).post(`/api/users/${followed.id}/follow`);
    const friendPost = await post(friend, 'Bài cũ của bạn bè');
    const followedPost = await post(followed, 'Bài cũ của người đang theo dõi');
    // 320 bài công khai mới hơn của người lạ (ghi thẳng vào DB cho nhanh)
    const later = Date.now() + 60_000;
    const strangerPosts = Array.from({ length: 320 }, (_, i) => ({ author: new mongoose.Types.ObjectId(stranger.id), content: `Bài người lạ ${i}`, privacy: 'public', topics: [], createdAt: new Date(later + i * 1000) }));
    await PostModel.insertMany(strangerPosts);
    const ids = (await recommended(viewer, '?limit=100')).posts.map((p) => p.id);
    await PostModel.deleteMany({ author: stranger.id }); // xoá ngay để không ảnh hưởng các test sau (bài "tương lai" luôn mới nhất)
    expect(ids).toContain(friendPost.id);
    expect(ids).toContain(followedPost.id);
  });

  it('có bài đã duyệt của nhóm mình tham gia và bài của trang mình theo dõi; mỗi bài kèm nguồn và lý do', async () => {
    const owner = await signUp(app);
    const friend = await signUp(app);
    const viewer = await signUp(app);
    const outsider = await signUp(app);
    await befriend(app, viewer, friend);
    const group = (await api(owner).post('/api/groups').send({ name: 'Nhóm của bảng tin', postApproval: true })).body.group;
    await api(viewer).post(`/api/groups/${group.id}/join`).send({ answers: [] });
    await api(owner).post(`/api/groups/${group.id}/members/${viewer.id}/approve`);
    const groupPost = (await api(owner).post(`/api/groups/${group.id}/posts`).send({ content: 'Bài trong nhóm đã duyệt' })).body.post;
    // người ngoài chỉ mới XIN vào (đang chờ duyệt) → chưa phải thành viên
    expect((await api(outsider).post(`/api/groups/${group.id}/join`).send({ answers: [] })).status).toBe(200);
    const page = (await api(owner).post('/api/pages').send({ name: 'Trang của bảng tin' })).body.page;
    await api(viewer).post(`/api/pages/${page.id}/follow`);
    const pagePost = (await api(owner).post(`/api/pages/${page.id}/posts`).send({ content: 'Bài của trang đang theo dõi' })).body.post;
    const friendPost = await post(friend, 'Bài của bạn bè trên bảng tin');

    const all = (await recommended(viewer)).posts;
    const byId = (id: string) => all.find((p) => p.id === id)!;
    expect(byId(groupPost.id)).toMatchObject({ feedSource: 'group' });
    expect(byId(groupPost.id).why).toContain('Bài trong nhóm bạn đã tham gia');
    expect(byId(pagePost.id)).toMatchObject({ feedSource: 'page' });
    expect(byId(pagePost.id).why).toContain('Bạn đang theo dõi trang này');
    expect(byId(friendPost.id)).toMatchObject({ feedSource: 'friend', why: expect.arrayContaining(['Bài của bạn bè']) });

    // Người chưa vào nhóm thì không thấy bài nhóm trên bảng tin; trang chưa theo dõi thì là bài gợi ý
    const outsiderFeed = (await recommended(outsider)).posts;
    expect(outsiderFeed.map((p) => p.id)).not.toContain(groupPost.id);
    expect(outsiderFeed.find((p) => p.id === pagePost.id)?.feedSource).toBe('suggested');
  });

  it('bài người lạ đúng chủ đề quan tâm có nguồn "interest" và lý do "Bạn quan tâm …"', async () => {
    const stranger = await signUp(app);
    const viewer = await signUpWithProfile(app, { interests: ['thu-cung'] });
    const catPost = await post(stranger, 'Mèo nhà mình lười quá, cả ngày chỉ ngủ');
    const found = ((await recommended(viewer)).posts).find((p) => p.id === catPost.id)!;
    expect(found.feedSource).toBe('interest');
    expect(found.why[0]).toMatch(/^Bạn quan tâm/);
  });

  it('người đang theo dõi (chưa kết bạn) được ưu tiên hơn người lạ dù bài cũ hơn một chút', async () => {
    const followed = await signUp(app);
    const stranger = await signUp(app);
    const viewer = await signUp(app);
    await api(viewer).post(`/api/users/${followed.id}/follow`);
    const older = await post(followed, 'Bài của người đang theo dõi');
    const newer = await post(stranger, 'Bài của người lạ');
    const ids = (await recommended(viewer)).posts.map((p) => p.id);
    expect(ids.indexOf(older.id)).toBeLessThan(ids.indexOf(newer.id));
  });

  it('chỉ trả bài được phép xem: không có bài riêng tư, bài "bạn bè" của người lạ, bài của người bị chặn, bài đã ẩn, bài nhóm, reel', async () => {
    const author = await signUp(app);
    const blocked = await signUp(app);
    const viewer = await signUp(app);
    await post(author, 'Công khai thì thấy');
    await post(author, 'Chỉ bạn bè', { privacy: 'friends' });
    await post(author, 'Chỉ mình tôi', { privacy: 'only_me' });
    await post(blocked, 'Bài của người bị chặn');
    await api(viewer).post(`/api/users/${blocked.id}/block`);
    const hidden = await post(author, 'Bài đã ẩn');
    await api(viewer).post(`/api/posts/${hidden.id}/hide`);
    await api(author).post('/api/reels').send({ video: '/uploads/v.mp4', caption: 'reel' });
    const group = (await api(author).post('/api/groups').send({ name: 'Nhóm' })).body.group;
    await api(author).post(`/api/groups/${group.id}/posts`).send({ content: 'Bài trong nhóm' });
    // DB test dùng chung, có phần ngẫu nhiên → đọc HẾT các trang thay vì chỉ trang đầu
    const contents: string[] = [];
    for (let skip = 0; ; skip += 100) {
      const page = await recommended(viewer, `?limit=100&skip=${skip}`);
      contents.push(...page.posts.map((p) => p.content));
      if (!page.hasMore) break;
    }
    expect(contents).toContain('Công khai thì thấy');
    for (const hiddenText of ['Chỉ bạn bè', 'Chỉ mình tôi', 'Bài của người bị chặn', 'Bài đã ẩn', 'Bài trong nhóm', 'reel']) expect(contents).not.toContain(hiddenText);
  });

  it('lâu không có bài mới: bài cũ vẫn được gợi ý nhưng xếp sau bài mới; phân trang với limit / skip và hasMore', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const old = await post(author, 'Bài rất cũ');
    await PostModel.collection.updateOne({ _id: new mongoose.Types.ObjectId(old.id) }, { $set: { createdAt: new Date(Date.now() - 40 * 24 * 3_600_000) } }); // createdAt của mongoose không sửa được qua updateOne → ghi thẳng
    for (let i = 0; i < 5; i++) await post(author, `Bài ${i}`);
    const everything = (await recommended(viewer, '?limit=100')).posts.map((p) => p.id);
    expect(everything).toContain(old.id);
    expect(everything.at(-1)).toBe(old.id); // bài cũ nhất có độ mới thấp nhất → đứng cuối
    const first = await recommended(viewer, '?limit=2');
    const second = await recommended(viewer, '?limit=2&skip=2');
    expect(first.hasMore).toBe(true);
    expect([...first.posts, ...second.posts].map((p) => p.id)).toEqual(everything.slice(0, 4));
    const last = await recommended(viewer, `?limit=5&skip=${everything.length - 1}`);
    expect(last.posts).toHaveLength(1);
    expect(last.hasMore).toBe(false);
  });

  it('bài cũ trong DB chưa có nhãn (thiếu trường topics) vẫn không gây lỗi; chưa đăng nhập → 401', async () => {
    const author = await signUp(app);
    const viewer = await signUp(app);
    const legacy = await post(author, 'Bài đời cũ');
    await PostModel.collection.updateOne({ _id: new mongoose.Types.ObjectId(legacy.id) }, { $unset: { topics: '' } });
    expect((await api(viewer).get('/api/posts/recommended')).status).toBe(200);
    expect((await request(app).get('/api/posts/recommended')).status).toBe(401);
  });
});

describe('Gợi ý kết bạn theo điểm chung (/api/friends/suggestions)', () => {
  const suggestions = async (u: TestUser, q = '') => (await api(u).get(`/api/friends/suggestions${q}`)).body.users as { id: string; suggestionReasons: string[] }[];

  it('nhiều bạn chung lên đầu, kèm lý do; không gợi ý bạn bè, người bị chặn, người đang có lời mời, chính mình', async () => {
    const me = await signUp(app);
    const f1 = await signUp(app);
    const f2 = await signUp(app);
    const twoMutual = await signUp(app);
    const oneMutual = await signUp(app);
    const nobody = await signUp(app);
    const blocked = await signUp(app);
    const invited = await signUp(app);
    await befriend(app, me, f1);
    await befriend(app, me, f2);
    await befriend(app, f1, twoMutual);
    await befriend(app, f2, twoMutual);
    await befriend(app, f1, oneMutual);
    await api(me).post(`/api/users/${blocked.id}/block`);
    await api(me).post('/api/friends/requests').send({ targetUserId: invited.id });

    const list = await suggestions(me, '?limit=30');
    const ids = list.map((u) => u.id);
    expect(ids.indexOf(twoMutual.id)).toBeLessThan(ids.indexOf(oneMutual.id));
    expect(ids.indexOf(oneMutual.id)).toBeLessThan(ids.indexOf(nobody.id));
    expect(list.find((u) => u.id === twoMutual.id)?.suggestionReasons).toEqual(['2 bạn chung']);
    for (const excluded of [me.id, f1.id, f2.id, blocked.id, invited.id]) expect(ids).not.toContain(excluded);
  });

  it('chung sở thích: người chọn cùng chủ đề hoặc hay đăng bài chủ đề đó được đẩy lên, lý do "Cùng quan tâm"', async () => {
    const me = await signUpWithProfile(app, { interests: ['lam-dep'] });
    const sameDeclared = await signUpWithProfile(app, { interests: ['lam-dep'] });
    const samePosts = await signUp(app);
    const different = await signUpWithProfile(app, { interests: ['game'] });
    for (let i = 0; i < 3; i++) await post(samePosts, `Chia sẻ routine chăm da và trang điểm ${i}`);
    const list = (await api(me).get('/api/friends/suggestions?limit=30')).body.users as { id: string; suggestionReasons: string[] }[];
    const ids = list.map((u) => u.id);
    expect(ids.indexOf(sameDeclared.id)).toBeLessThan(ids.indexOf(different.id));
    expect(ids.indexOf(samePosts.id)).toBeLessThan(ids.indexOf(different.id));
    expect(list.find((u) => u.id === sameDeclared.id)?.suggestionReasons).toEqual(['Cùng quan tâm: Làm đẹp']);
    expect(list.find((u) => u.id === different.id)?.suggestionReasons).toEqual([]);
  });

  it('người mới tinh chưa có gì → vẫn có gợi ý (người mới tham gia); limit được giới hạn; id không trùng', async () => {
    const me = await signUp(app);
    await signUp(app);
    const list = await suggestions(me, '?limit=1');
    expect(list).toHaveLength(1);
    const many = await suggestions(me, '?limit=999');
    expect(many.length).toBeLessThanOrEqual(30);
    expect(new Set(many.map((u) => u.id)).size).toBe(many.length);
  });

  it('không gợi ý email / thông tin riêng tư', async () => {
    const me = await signUp(app);
    await signUp(app);
    const raw = (await api(me).get('/api/friends/suggestions')).body.users[0];
    expect(raw.email).toBeUndefined();
    expect(raw.interests).toBeUndefined();
    expect(await UserModel.countDocuments()).toBeGreaterThan(1);
  });
});
