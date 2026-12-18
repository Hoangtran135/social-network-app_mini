import jwt from 'jsonwebtoken';
import { Request, Response, NextFunction } from 'express';
import { UserModel } from './models/User';

// Xử lý đăng nhập bằng token (JWT):
// - createToken: tạo token khi đăng nhập / đăng ký (hạn 7 ngày)
// - getUserIdFromToken: đọc token → id người dùng (chỉ kiểm tra chữ ký, không hỏi database)
// - checkToken: kiểm tra đầy đủ: token đúng, tài khoản còn tồn tại, mật khẩu chưa bị đổi từ lúc cấp token (dùng cho cả API và Socket.io)
// - requireAuth: middleware chặn các API cần đăng nhập (checkToken + tài khoản không bị khoá), gắn req.userId + req.userRole
// - requireAdmin: dùng SAU requireAuth, chỉ cho quản trị hệ thống (role = admin)

if (process.env.NODE_ENV === 'production' && !process.env.JWT_SECRET) {
  throw new Error('JWT_SECRET must be set in production');
}

const JWT_SECRET = process.env.JWT_SECRET || 'dev-jwt-secret-change-in-production';

// Cho TypeScript biết mọi request đều có thể có req.userId (được gắn bởi requireAuth)
declare module 'express-serve-static-core' {
  interface Request {
    userId: string;
    userRole: 'user' | 'admin';
  }
}

/** version = user.tokenVersion lúc cấp token. Đổi mật khẩu làm số này tăng lên, nên mọi token cũ hết dùng được. */
export function createToken(userId: string, version = 0) {
  return jwt.sign({ sub: userId, version }, JWT_SECRET, { expiresIn: '7d' });
}

/** Đọc nội dung token, hoặc null nếu token sai / hết hạn. Token cấp trước khi có "version" thì coi như version = 0. */
function readToken(token: string | undefined): { userId: string; version: number } | null {
  if (!token) return null;
  try {
    const payload = jwt.verify(token, JWT_SECRET) as { sub: string; version?: number };
    return { userId: payload.sub, version: payload.version ?? 0 };
  } catch {
    return null;
  }
}

/** Trả về id người dùng trong token, hoặc null nếu token sai / hết hạn. */
export function getUserIdFromToken(token: string | undefined): string | null {
  return readToken(token)?.userId ?? null;
}

/** Token trong header "Authorization: Bearer <token>" của request (không có thì undefined). */
function bearerToken(req: Request): string | undefined {
  const header = req.headers.authorization;
  return header?.startsWith('Bearer ') ? header.slice(7) : undefined;
}

/** Id người dùng của request, hoặc null nếu không có token / token sai / hết hạn. */
export function getUserIdFromRequest(req: Request) {
  return getUserIdFromToken(bearerToken(req));
}

export const BANNED_MESSAGE = 'Tài khoản của bạn đã bị khoá. Liên hệ quản trị viên nếu bạn cho rằng đây là nhầm lẫn.';

/** Kiểm tra token đầy đủ (có hỏi database). Trả về null nếu không dùng được: token sai, tài khoản không còn, hoặc đã đổi mật khẩu sau khi cấp token. */
/** Tìm người dùng của token (chỉ lấy các trường cần kiểm tra). Id sai định dạng → coi như không tồn tại. */
async function findTokenUser(userId: string) {
  try {
    return await UserModel.findById(userId).select('banned role tokenVersion').lean();
  } catch {
    return null;
  }
}

export async function checkToken(token: string | undefined): Promise<{ userId: string; banned: boolean; role: 'user' | 'admin' } | null> {
  const session = readToken(token);
  if (!session) return null;
  const user = await findTokenUser(session.userId);
  if (!user) return null;
  if (session.version !== (user.tokenVersion ?? 0)) return null;
  const role = user.role === 'admin' ? 'admin' : 'user'; // giá trị lạ trong database coi như người dùng thường
  return { userId: session.userId, banned: !!user.banned, role };
}

/** Middleware: client phải gửi header "Authorization: Bearer <token>" hợp lệ; tài khoản phải còn tồn tại và không bị khoá. */
export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const account = await checkToken(bearerToken(req));
  if (!account) return res.status(401).json({ error: 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.' });
  if (account.banned) return res.status(401).json({ error: BANNED_MESSAGE, code: 'banned' });
  req.userId = account.userId;
  req.userRole = account.role;
  next();
}

/** Middleware (dùng sau requireAuth): chỉ quản trị hệ thống. */
export function requireAdmin(req: Request, res: Response, next: NextFunction) {
  if (req.userRole !== 'admin') return res.status(403).json({ error: 'Chỉ quản trị viên hệ thống mới có quyền này.' });
  next();
}
