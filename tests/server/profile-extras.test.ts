import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import type { Express } from 'express';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, TestUser } from './helpers';
import { isValidBirthDate } from '../../server/validation';

// Hồ sơ: ngày sinh (người khác chỉ thấy ngày + tháng) và tình trạng mối quan hệ.

let app: Express;
beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
});
afterAll(disconnectTestDb);

const api = (u: TestUser) => as(app, u);
const updateProfile = (u: TestUser, body: Record<string, unknown>) => api(u).patch('/api/users/me').send(body);
const viewProfile = async (viewer: TestUser, owner: TestUser) => (await api(viewer).get(`/api/users/${owner.id}`)).body.user;

describe('Kiểm tra ngày sinh (isValidBirthDate)', () => {
  it('ngày có thật, trong quá khứ, từ năm 1900 → hợp lệ; chuỗi rỗng (xoá) cũng hợp lệ', () => {
    expect(isValidBirthDate('2000-03-15')).toBe(true);
    expect(isValidBirthDate('1900-01-01')).toBe(true);
    expect(isValidBirthDate('')).toBe(true);
  });

  it('sai định dạng, ngày không có thật, ở tương lai hoặc trước 1900 → không hợp lệ', () => {
    expect(isValidBirthDate('15/03/2000')).toBe(false);
    expect(isValidBirthDate('2001-02-29')).toBe(false); // 2001 không phải năm nhuận
    expect(isValidBirthDate('2000-13-01')).toBe(false);
    expect(isValidBirthDate('2999-01-01')).toBe(false);
    expect(isValidBirthDate('1899-12-31')).toBe(false);
  });
});

describe('Ngày sinh và tình trạng mối quan hệ trong hồ sơ', () => {
  it('lưu được; chính chủ thấy ngày sinh đầy đủ, người khác chỉ thấy tháng-ngày', async () => {
    const owner = await signUp(app);
    const viewer = await signUp(app);
    const res = await updateProfile(owner, { birthDate: '2000-03-15', relationship: 'single' });
    expect(res.status).toBe(200);
    expect(res.body.user).toMatchObject({ birthDate: '2000-03-15', birthday: '03-15', relationship: 'single' });

    const seen = await viewProfile(viewer, owner);
    expect(seen).toMatchObject({ birthday: '03-15', relationship: 'single' });
    expect(seen.birthDate).toBeUndefined(); // năm sinh là riêng tư
  });

  it('gửi chuỗi rỗng → xoá ngày sinh và tình trạng khỏi hồ sơ', async () => {
    const owner = await signUp(app);
    await updateProfile(owner, { birthDate: '1999-12-01', relationship: 'married' });
    const res = await updateProfile(owner, { birthDate: '', relationship: '' });
    expect(res.status).toBe(200);
    expect(res.body.user.birthDate).toBeUndefined();
    expect(res.body.user.birthday).toBeUndefined();
    expect(res.body.user.relationship).toBeUndefined();
  });

  it('ngày sinh sai hoặc tình trạng lạ → 400, hồ sơ không đổi', async () => {
    const owner = await signUp(app);
    expect((await updateProfile(owner, { birthDate: '2001-02-29' })).status).toBe(400);
    expect((await updateProfile(owner, { relationship: 'secret' })).status).toBe(400);
    const me = (await api(owner).get('/api/auth/me')).body.user;
    expect(me.birthDate).toBe('2000-01-15'); // vẫn là ngày sinh lúc đăng ký
    expect(me.relationship).toBeUndefined();
  });

  it('danh sách bạn bè cũng có sinh nhật (tháng-ngày) để hiện "Sinh nhật hôm nay"', async () => {
    const a = await signUp(app);
    const b = await signUp(app);
    await updateProfile(b, { birthDate: '1998-07-20' });
    const sent = await api(a).post('/api/friends/requests').send({ targetUserId: b.id });
    await api(b).post(`/api/friends/requests/${sent.body.request.id}/accept`);
    const friends = (await api(a).get('/api/friends')).body.friends as { id: string; birthday?: string }[];
    expect(friends.find((f) => f.id === b.id)?.birthday).toBe('07-20');
  });
});
