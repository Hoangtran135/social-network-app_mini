import 'express-async-errors'; // Express 4 không tự bắt lỗi trong hàm async → có dòng này thì lỗi mới tới được errorHandler ở cuối file
import express, { NextFunction, Request, Response } from 'express';
import cors from 'cors';
import { rateLimit, ipKeyGenerator } from 'express-rate-limit';
import mongoSanitize from 'express-mongo-sanitize';
import { authRouter } from './routes/auth';
import { usersRouter } from './routes/users';
import { postsRouter } from './routes/posts';
import { commentsRouter } from './routes/comments.routes';
import { groupsRouter } from './routes/groups';
import { pagesRouter } from './routes/pages';
import { reelsRouter } from './routes/reels.routes';
import { adminRouter } from './routes/admin';
import { trendingRouter } from './routes/trending.routes';
import { signalsRouter } from './routes/signals.routes';
import { reportsRouter } from './routes/reports.routes';
import { searchRouter } from './routes/search';
import { friendsRouter } from './routes/friends';
import { notificationsRouter } from './routes/notifications.routes';
import { messagesRouter } from './routes/messages';
import { storiesRouter } from './routes/stories';
import { uploadRouter, serveUploads } from './routes/upload.routes';
import { getUserIdFromRequest } from './jwtAuth';
import { allowedOrigins } from './utils/origins';

// Dựng ứng dụng Express = một dãy "middleware" (hàm chạy lần lượt cho mỗi request) rồi tới các nhóm API.
// Đường đi của một request: header bảo mật → CORS → đọc JSON → chống chèn lệnh MongoDB → giới hạn số request → route → errorHandler.
//
// Tách riêng khỏi server.ts để bộ test dựng được app mà không cần mở cổng mạng, không cần Vite.

const isProduction = process.env.NODE_ENV === 'production';
const MINUTE_MS = 60_000;

/**
 * "Khoá" để đếm số request của bộ giới hạn chung:
 *  - đã đăng nhập → đếm theo TÀI KHOẢN, nên nhiều người dùng chung một mạng (wifi trường, quán cà phê) không bị chặn lây nhau;
 *  - chưa đăng nhập → đếm theo địa chỉ IP (ipKeyGenerator gộp các IPv6 cùng dải để không lách được bằng cách đổi IP).
 */
export function rateLimitKey(req: Request) {
  const userId = getUserIdFromRequest(req);
  if (userId) return `user:${userId}`;
  return `ip:${ipKeyGenerator(req.ip ?? '')}`;
}

/** Middleware: gắn vài header bảo mật cơ bản vào mọi phản hồi. */
function securityHeaders(_req: Request, res: Response, next: NextFunction) {
  res.setHeader('X-Content-Type-Options', 'nosniff'); // cấm trình duyệt tự đoán loại file
  res.setHeader('X-Frame-Options', 'DENY'); // không cho trang khác nhúng app vào iframe (chống lừa bấm - clickjacking)
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin'); // không gửi đường dẫn đầy đủ sang trang khác
  next();
}

/** Giới hạn số request: 300 / phút cho mọi API; riêng đăng nhập, đăng ký... chỉ 20 / 15 phút theo địa chỉ IP (chống dò mật khẩu). */
function addRateLimits(app: express.Express) {
  const message = { error: 'Quá nhiều yêu cầu, vui lòng thử lại sau.' };
  app.use('/api', rateLimit({ windowMs: MINUTE_MS, limit: 300, keyGenerator: rateLimitKey, message }));

  const sensitivePaths = [
    '/api/auth/login',
    '/api/auth/register',
    '/api/auth/forgot-password',
    '/api/auth/reset-password',
    '/api/auth/verify-email',
    '/api/auth/resend-verification',
  ];
  app.use(sensitivePaths, rateLimit({ windowMs: 15 * MINUTE_MS, limit: 20, message }));
}

/** Các nhóm API. Vd authRouter có route '/login' thì địa chỉ đầy đủ là /api/auth/login. */
function addRoutes(app: express.Express) {
  app.use('/api/auth', authRouter);
  app.use('/api/users', usersRouter);
  app.use('/api/friends', friendsRouter);
  app.use('/api/posts', postsRouter);
  app.use('/api/comments', commentsRouter);
  app.use('/api/stories', storiesRouter);
  app.use('/api/reels', reelsRouter);
  app.use('/api/groups', groupsRouter);
  app.use('/api/pages', pagesRouter);
  app.use('/api/messages', messagesRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/search', searchRouter);
  app.use('/api/trending', trendingRouter);
  app.use('/api/signals', signalsRouter);
  app.use('/api/reports', reportsRouter);
  app.use('/api/upload', uploadRouter);
  app.use('/api/admin', adminRouter);
  app.use('/uploads', serveUploads); // ảnh / video đã tải lên
  app.get('/api/health', (_req, res) => res.json({ status: 'ok' }));
}

export function createApp({ rateLimits = true }: { rateLimits?: boolean } = {}) {
  const app = express();
  app.set('trust proxy', 1); // server chạy sau 1 lớp proxy (Nginx) → tin header X-Forwarded-For để lấy đúng IP người dùng
  app.disable('x-powered-by'); // không khoe "chạy bằng Express" cho kẻ dò lỗ hổng
  app.use(securityHeaders);

  const origins = allowedOrigins();
  app.use(cors({ origin: origins.length > 0 ? origins : true, credentials: true }));
  app.use(express.json()); // đọc dữ liệu JSON gửi lên, đặt vào req.body
  app.use(mongoSanitize()); // xoá các khoá bắt đầu bằng "$" trong dữ liệu gửi lên (chống chèn lệnh MongoDB)

  if (rateLimits) addRateLimits(app);
  addRoutes(app);
  return app;
}

/** Lỗi thường gặp → mã HTTP và câu báo dễ hiểu. Lỗi lạ → null. */
function describeKnownError(err: { status?: number; name?: string; code?: number }) {
  if (err.name === 'CastError') return { status: 400, error: 'ID không hợp lệ.' }; // vd /posts/abc
  if (err.code === 11000) return { status: 409, error: 'Dữ liệu đã tồn tại.' }; // vi phạm ràng buộc duy nhất, vd gửi 2 lời mời cùng lúc
  if (err.status === 400 && err.name === 'SyntaxError') {
    return { status: 400, error: 'Dữ liệu gửi lên không phải JSON hợp lệ.' };
  }
  return null;
}

/** Bắt mọi lỗi chưa được xử lý ở các route → trả JSON thay vì làm sập server. Phải gắn SAU cùng. */
export function errorHandler(
  err: { status?: number; name?: string; message?: string; code?: number },
  _req: Request,
  res: Response,
  next: NextFunction
) {
  // Đã gửi một phần phản hồi thì không thể trả JSON nữa → để Express đóng kết nối (nếu bỏ mặc, kết nối sẽ treo mãi)
  if (res.headersSent) {
    next(err);
    return;
  }
  const known = describeKnownError(err);
  if (known) {
    res.status(known.status).json({ error: known.error });
    return;
  }
  console.error('Lỗi khi xử lý request:', err);
  const error = isProduction ? 'Đã có lỗi xảy ra, vui lòng thử lại sau.' : String(err.message || err);
  res.status(err.status || 500).json({ error });
}
