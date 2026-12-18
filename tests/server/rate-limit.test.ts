import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import type { Request } from 'express';
import { connectTestDb, disconnectTestDb, buildApp, signUp, as } from './helpers';
import { rateLimitKey } from '../../server/app';
import { createToken } from '../../server/jwtAuth';

// Bộ giới hạn chung 300 request / phút: người đã đăng nhập đếm theo TÀI KHOẢN, người chưa đăng nhập đếm theo địa chỉ IP.

beforeAll(connectTestDb);
afterAll(disconnectTestDb);

/** Request giả chỉ có header và IP (đủ cho hàm rateLimitKey). */
const fakeRequest = (headers: Record<string, string>, ip?: string) => ({ headers, ip }) as unknown as Request;

describe('Khoá đếm của bộ giới hạn (rateLimitKey)', () => {
  it('token hợp lệ → đếm theo tài khoản', () => {
    expect(rateLimitKey(fakeRequest({ authorization: `Bearer ${createToken('abc123')}` }, '1.2.3.4'))).toBe('user:abc123');
  });

  it('không có token, token sai hoặc thiếu chữ "Bearer" → đếm theo IP', () => {
    expect(rateLimitKey(fakeRequest({}, '1.2.3.4'))).toBe('ip:1.2.3.4');
    expect(rateLimitKey(fakeRequest({ authorization: 'Bearer hong' }, '1.2.3.4'))).toBe('ip:1.2.3.4');
    expect(rateLimitKey(fakeRequest({ authorization: createToken('abc123') }, '1.2.3.4'))).toBe('ip:1.2.3.4');
  });

  it('các địa chỉ IPv6 cùng một dải dùng chung khoá (không lách được bằng cách đổi IP); thiếu IP vẫn có khoá', () => {
    expect(rateLimitKey(fakeRequest({}, '2001:db8:1:1::1'))).toBe(rateLimitKey(fakeRequest({}, '2001:db8:1:1::2')));
    expect(rateLimitKey(fakeRequest({}))).toBe('ip:');
  });
});

describe('Giới hạn 300 request / phút', () => {
  it('một tài khoản gọi quá 300 lần → 429, nhưng người khác dùng chung mạng (cùng IP) vẫn dùng bình thường', async () => {
    const app = buildApp({ rateLimits: true });
    const heavy = await signUp(app, 'Gọi nhiều');
    const other = await signUp(app, 'Người khác');
    for (let i = 0; i < 300; i++) {
      expect((await as(app, heavy).get('/api/health')).status).toBe(200);
    }
    const blocked = await as(app, heavy).get('/api/health');
    expect(blocked.status).toBe(429);
    expect(blocked.body.error).toBe('Quá nhiều yêu cầu, vui lòng thử lại sau.');
    expect((await as(app, other).get('/api/health')).status).toBe(200);
    expect((await request(app).get('/api/health')).status).toBe(200); // khách chưa đăng nhập: khoá theo IP, tính riêng
  });
});
