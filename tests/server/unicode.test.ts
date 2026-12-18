import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, createPost, TestUser } from './helpers';

// Chữ tiếng Việt có hai cách mã hoá trông y hệt nhau trên màn hình:
//  - "dựng sẵn" (NFC): "ệ" là 1 ký tự — đa số bộ gõ tạo ra dạng này;
//  - "tổ hợp" (NFD): "e" + dấu nặng + dấu mũ rời — một số bộ gõ (vd Unikey chọn "Unicode tổ hợp") hoặc chữ dán từ nơi khác.
// Server chuẩn hoá mọi chữ người dùng gửi lên về NFC (hàm text() trong server/validation/fields.ts) và chuẩn hoá cả từ khoá tìm kiếm
// (containsRegex trong server/utils/regex.ts) → gõ kiểu nào cũng lưu, tìm, gắn #hashtag và tự gán chủ đề giống nhau.

let app: Express;
let me: TestUser;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
  me = await signUp(app, 'Unicode');
});
afterAll(disconnectTestDb);

const nfd = (text: string) => text.normalize('NFD');
const nfc = (text: string) => text.normalize('NFC');
const uniq = () => Math.random().toString(36).slice(2, 8);

describe('Lưu dữ liệu: chữ tổ hợp được đổi về dựng sẵn', () => {
  it('nội dung bài viết', async () => {
    const post = await createPost(app, me, { content: nfd('Đi chơi Hà Nội vui quá') });
    expect(post.content).toBe(nfc('Đi chơi Hà Nội vui quá'));
  });

  it('bình luận', async () => {
    const post = await createPost(app, me);
    const res = await as(app, me).post('/api/comments').send({ postId: post.id, content: nfd('Hay quá trời luôn') });
    expect(res.status).toBe(200);
    expect(res.body.comment.content).toBe(nfc('Hay quá trời luôn'));
  });

  it('tên hiển thị khi sửa hồ sơ', async () => {
    const res = await as(app, me).patch('/api/users/me').send({ name: nfd('Nguyễn Thị Ánh') });
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe(nfc('Nguyễn Thị Ánh'));
  });

  it('tên nhóm và tên trang', async () => {
    const group = await as(app, me).post('/api/groups').send({ name: nfd('Hội yêu Đà Lạt') });
    const page = await as(app, me).post('/api/pages').send({ name: nfd('Quán Phở Thìn') });
    expect(group.body.group.name).toBe(nfc('Hội yêu Đà Lạt'));
    expect(page.body.page.name).toBe(nfc('Quán Phở Thìn'));
  });

  it('độ dài tính theo dạng dựng sẵn: tên 100 chữ "ệ" gõ kiểu tổ hợp (300 mã) vẫn hợp lệ', async () => {
    const name = nfd('ệ'.repeat(100));
    expect(name.length).toBe(300);
    const res = await as(app, me).patch('/api/users/me').send({ name });
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('ệ'.repeat(100));
  });
});

describe('#Hashtag: gõ kiểu nào cũng ra cùng một tag, bấm vào là thấy bài', () => {
  it('bài viết gõ tổ hợp → tag đầy đủ (không bị cắt cụt), tìm theo tag dựng sẵn / tổ hợp đều thấy', async () => {
    const tag = `việt${uniq()}`;
    const post = await createPost(app, me, { content: nfd(`Yêu lắm #${tag}`) });
    expect(post.hashtags).toEqual([tag]);
    for (const query of [tag, nfd(tag), `#${nfd(tag)}`]) {
      const res = await as(app, me).get(`/api/posts?tag=${encodeURIComponent(query)}`);
      expect((res.body.posts as { id: string }[]).map((p) => p.id)).toContain(post.id);
    }
  });
});

describe('Tìm kiếm: từ khoá gõ tổ hợp vẫn khớp nội dung đã lưu', () => {
  it('tìm bài viết (/api/search)', async () => {
    const word = `Hồ Gươm ${uniq()}`;
    const post = await createPost(app, me, { content: `Sáng nay dạo ${word} thật mát` });
    for (const query of [word, nfd(word)]) {
      const res = await as(app, me).get(`/api/search?type=posts&q=${encodeURIComponent(query)}`);
      expect((res.body.posts as { post: { id: string } }[]).map((h) => h.post.id)).toContain(post.id);
    }
  });

  it('tìm người theo tên (/api/users?q=)', async () => {
    const other = await signUp(app, 'Tên');
    const name = `Phạm Thị Duyên ${uniq()}`;
    await as(app, other).patch('/api/users/me').send({ name });
    for (const query of [name, nfd(name)]) {
      const res = await as(app, me).get(`/api/users?q=${encodeURIComponent(query)}`);
      expect((res.body.users as { id: string }[]).map((u) => u.id)).toContain(other.id);
    }
  });

  it('người khác tìm nhóm và trang theo tên (/api/groups?q=, /api/pages?q=)', async () => {
    const stranger = await signUp(app, 'Người tìm');
    const suffix = uniq();
    const group = await as(app, me).post('/api/groups').send({ name: `Hội Đạp Xe ${suffix}` });
    const page = await as(app, me).post('/api/pages').send({ name: `Tiệm Bánh Mì ${suffix}` });
    const groups = await as(app, stranger).get(`/api/groups?q=${encodeURIComponent(nfd(`Đạp Xe ${suffix}`))}`);
    const pages = await as(app, stranger).get(`/api/pages?q=${encodeURIComponent(nfd(`Bánh Mì ${suffix}`))}`);
    expect((groups.body.groups as { id: string }[]).map((g) => g.id)).toContain(group.body.group.id);
    expect((pages.body.pages as { id: string }[]).map((p) => p.id)).toContain(page.body.page.id);
  });
});

describe('Tự gán chủ đề cho bài viết', () => {
  it.each([
    ['gõ có dấu', 'Cuối tuần đi du lịch Đà Lạt', 'du-lich'],
    ['gõ không dấu', 'cuoi tuan di du lich da lat', 'du-lich'],
    ['gõ tổ hợp', nfd('Cuối tuần đi du lịch Đà Lạt'), 'du-lich'],
    ['gõ không dấu, cụm "nấu ăn"', 'hom nay nau an mon moi', 'am-thuc'],
  ])('%s → có chủ đề %s', async (_label, content, topic) => {
    const post = await createPost(app, me, { content });
    expect(post.topics).toContain(topic);
  });

  it('gõ không dấu câu thông dụng "co van de" → không bị gán chủ đề Khởi nghiệp', async () => {
    const post = await createPost(app, me, { content: 'co van de gi khong ban oi' });
    expect(post.topics).not.toContain('khoi-nghiep');
  });
});
