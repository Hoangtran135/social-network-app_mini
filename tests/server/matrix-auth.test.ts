import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import jwt from 'jsonwebtoken';
import type { Express } from 'express';
import { createToken } from '../../server/jwtAuth';
import { UserModel } from '../../server/models/User';
import { buildApp, connectTestDb, disconnectTestDb, signUp, as, bogusId, TestUser } from './helpers';
import { PUBLIC_ROUTES, ADMIN_ROUTES, USER_ROUTES, PROTECTED_ROUTES, fillPath, listAppRoutes, Route } from './routeTable';

// MA TRẬN XÁC THỰC: MỌI route cần đăng nhập × MỌI kiểu "chưa đăng nhập hợp lệ" → luôn 401, không lộ dữ liệu.
// Thêm: route quản trị × người dùng thường → 403; route công khai không đòi token.

let app: Express;
let banned: TestUser;
let normal: TestUser;
let groupOwner: TestUser;
let pageOwner: TestUser;
let admin: TestUser;

/** Token đã hết hạn: tạo token "từ 8 ngày trước" (token sống 7 ngày) bằng đồng hồ giả. */
function expiredToken(userId: string) {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(Date.now() - 8 * 24 * 3600 * 1000);
  const token = createToken(userId);
  vi.useRealTimers();
  return token;
}

beforeAll(async () => {
  await connectTestDb();
  app = buildApp();
  [banned, normal, groupOwner, pageOwner, admin] = await Promise.all(['Banned', 'Normal', 'GroupOwner', 'PageOwner', 'Admin'].map((label) => signUp(app, label)));
  await UserModel.updateOne({ _id: banned.id }, { banned: true });
  await UserModel.updateOne({ _id: admin.id }, { role: 'admin' });
  await as(app, groupOwner).post('/api/groups').send({ name: 'Nhóm của tôi' });
  await as(app, pageOwner).post('/api/pages').send({ name: 'Trang của tôi' });
});
afterAll(disconnectTestDb);

/** Gửi request tới một route (tham số = id đúng định dạng nhưng không tồn tại), có thể kèm header Authorization. */
function send([method, path]: Route, authorization?: string) {
  let req = request(app)[method](fillPath(path, {}, bogusId));
  if (authorization !== undefined) req = req.set('Authorization', authorization);
  return method === 'get' || method === 'delete' ? req : req.send({});
}

describe('Bảng route khớp với server', () => {
  it('mọi route trong server đều có trong bảng (không route nào bị bỏ sót khỏi các ma trận)', () => {
    const table = new Set([...PUBLIC_ROUTES, ...PROTECTED_ROUTES].map(([m, p]) => `${m.toUpperCase()} ${p}`));
    const missing = listAppRoutes(app).filter((r) => r !== 'GET /api/health' && !table.has(r));
    expect(missing).toEqual([]);
  });
  it('mọi route trong bảng đều tồn tại thật (không ghi nhầm đường dẫn)', () => {
    const real = new Set(listAppRoutes(app));
    const wrong = [...PUBLIC_ROUTES, ...PROTECTED_ROUTES].map(([m, p]) => `${m.toUpperCase()} ${p}`).filter((r) => !real.has(r));
    expect(wrong).toEqual([]);
  });
  it('không có route trùng lặp trong bảng', () => {
    const all = [...PUBLIC_ROUTES, ...PROTECTED_ROUTES].map(([m, p]) => `${m} ${p}`);
    expect(new Set(all).size).toBe(all.length);
  });
});

describe(`Chưa đăng nhập hợp lệ → 401 (${PROTECTED_ROUTES.length} route × 7 kiểu token)`, () => {
  // Mỗi kiểu: [tên, hàm tạo header (undefined = không gửi header)]
  const variants: [string, () => string | undefined][] = [
    ['không gửi header', () => undefined],
    ['"Bearer " rỗng', () => 'Bearer '],
    ['token rác', () => 'Bearer abc.def.ghi'],
    ['token ký bằng khoá bí mật khác', () => `Bearer ${jwt.sign({ sub: normal.id }, 'khoa-bi-mat-gia-mao')}`],
    ['token hết hạn', () => `Bearer ${expiredToken(normal.id)}`],
    ['token của tài khoản không còn tồn tại', () => `Bearer ${createToken(bogusId)}`],
    ['tài khoản bị khoá', () => `Bearer ${banned.token}`],
  ];
  for (const route of PROTECTED_ROUTES) {
    for (const [label, header] of variants) {
      it(`${route[0].toUpperCase()} ${route[1]} | ${label}`, async () => {
        const res = await send(route, header());
        expect(res.status).toBe(401);
        expect(typeof res.body.error).toBe('string');
        if (label === 'tài khoản bị khoá') expect(res.body.code).toBe('banned');
        expect(JSON.stringify(res.body)).not.toMatch(/passwordHash|token":/);
      });
    }
  }
});

describe(`Route quản trị: người dùng thường → 403 (${ADMIN_ROUTES.length} route × 3 kiểu người dùng)`, () => {
  // Làm chủ nhóm / chủ trang KHÔNG cho quyền quản trị hệ thống
  const users: [string, () => TestUser][] = [['người dùng thường', () => normal], ['chủ một nhóm', () => groupOwner], ['chủ một trang', () => pageOwner]];
  for (const route of ADMIN_ROUTES) {
    for (const [label, user] of users) {
      it(`${route[0].toUpperCase()} ${route[1]} | ${label}`, async () => {
        const res = await send(route, `Bearer ${user().token}`);
        expect(res.status).toBe(403);
        expect(res.body.error).toBe('Chỉ quản trị viên hệ thống mới có quyền này.');
      });
    }
  }
});

describe(`Route quản trị: quản trị viên đi qua lớp kiểm tra quyền (${ADMIN_ROUTES.length})`, () => {
  for (const route of ADMIN_ROUTES) {
    it(`${route[0].toUpperCase()} ${route[1]} → không 401/403, không lỗi 500`, async () => {
      const res = await send(route, `Bearer ${admin.token}`);
      expect([401, 403]).not.toContain(res.status);
      expect(res.status).toBeLessThan(500);
    });
  }
});

describe(`Route người dùng: người dùng thường đi qua lớp xác thực (${USER_ROUTES.length})`, () => {
  for (const route of USER_ROUTES) {
    it(`${route[0].toUpperCase()} ${route[1]} → không 401, không lỗi 500`, async () => {
      const res = await send(route, `Bearer ${normal.token}`);
      expect(res.status).not.toBe(401);
      expect(res.status).toBeLessThan(500);
    });
  }
});

describe(`Route công khai không đòi token (${PUBLIC_ROUTES.length} route × 3 kiểu)`, () => {
  const variants: [string, () => string | undefined][] = [
    ['không gửi header', () => undefined],
    ['token rác', () => 'Bearer abc'],
    ['tài khoản bị khoá', () => `Bearer ${banned.token}`],
  ];
  for (const route of PUBLIC_ROUTES) {
    for (const [label, header] of variants) {
      it(`${route[1]} | ${label} → 400 vì thiếu dữ liệu (không phải 401)`, async () => {
        const res = await send(route, header());
        expect(res.status).toBe(400);
        expect(res.body.error).toBe('Dữ liệu không hợp lệ.');
      });
    }
  }
  it('GET /api/health không cần đăng nhập', async () => {
    expect((await request(app).get('/api/health')).body).toEqual({ status: 'ok' });
  });
});
