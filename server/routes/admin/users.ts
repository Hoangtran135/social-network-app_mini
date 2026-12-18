import { Router } from 'express';
import { UserModel } from '../../models/User';
import { validate, banUserSchema, setUserRoleSchema } from '../../validation';
import { pageParams } from '../../utils/pagination';
import { containsRegex } from '../../utils/regex';
import { logAdminAction } from '../../services/auditLog';
import { emitToUser, disconnectUser } from '../../socketServer';
import { adminUserToJson } from './format';
import { searchText } from './helpers';

// Quản trị người dùng: danh sách, khoá / mở khoá tài khoản, cấp / thu hồi quyền quản trị.

export const adminUsersRouter = Router();

const USER_NOT_FOUND = 'Không tìm thấy người dùng.';

/** ?filter= → điều kiện lọc người dùng. */
const USER_FILTERS: Record<string, object> = {
  admin: { role: 'admin' },
  user: { role: { $ne: 'admin' } },
  banned: { banned: true },
  online: { isOnline: true },
};

/** Danh sách người dùng: lọc bằng ?filter=, tìm theo tên / username / email bằng ?q=. */
adminUsersRouter.get('/', async (req, res) => {
  const filter: Record<string, unknown> = { ...USER_FILTERS[String(req.query.filter)] };
  const query = searchText(req.query.q);
  if (query) {
    const regex = containsRegex(query);
    filter.$or = [{ name: regex }, { username: regex }, { email: regex }];
  }
  const { limit, skip } = pageParams(req.query, 30);
  const [users, total] = await Promise.all([
    UserModel.find(filter).sort({ joinDate: -1 }).skip(skip).limit(limit),
    UserModel.countDocuments(filter),
  ]);
  res.json({ users: users.map(adminUserToJson), total });
});

/** Khoá / mở khoá tài khoản. Không tự khoá mình; muốn khoá một quản trị viên thì phải thu hồi quyền của họ trước. */
adminUsersRouter.patch('/:id/ban', validate(banUserSchema), async (req, res) => {
  const { banned } = req.body;
  const reason: string | undefined = req.body.reason || undefined;
  const user = await UserModel.findById(req.params.id);
  if (!user) return res.status(404).json({ error: USER_NOT_FOUND });
  if (banned && user.id === req.userId) return res.status(400).json({ error: 'Bạn không thể tự khoá tài khoản của mình.' });
  if (banned && user.role === 'admin') {
    return res.status(400).json({ error: 'Hãy thu hồi quyền quản trị trước khi khoá tài khoản này.' });
  }

  user.banned = banned;
  if (banned) {
    user.banReason = reason;
    user.bannedAt = new Date();
    user.isOnline = false;
  } else {
    user.banReason = undefined;
    user.bannedAt = undefined;
  }
  await user.save();

  if (banned) {
    await logAdminAction(req.userId, 'user.ban', 'user', user.id, { reason });
    // Người đó đang mở trang thì báo lý do rồi ngắt kết nối realtime ngay
    emitToUser(user.id, 'account:banned', { reason });
    disconnectUser(user.id);
  } else {
    await logAdminAction(req.userId, 'user.unban', 'user', user.id);
  }
  res.json({ user: adminUserToJson(user) });
});

/** Cấp / thu hồi quyền quản trị. Không tự đổi quyền của mình (tránh hệ thống không còn quản trị viên nào). */
adminUsersRouter.patch('/:id/role', validate(setUserRoleSchema), async (req, res) => {
  const { role } = req.body;
  const user = await UserModel.findById(req.params.id);
  if (!user) return res.status(404).json({ error: USER_NOT_FOUND });
  if (user.id === req.userId) return res.status(400).json({ error: 'Bạn không thể tự đổi quyền của mình.' });
  if (role === 'admin' && user.banned) {
    return res.status(400).json({ error: 'Không thể cấp quyền quản trị cho tài khoản đang bị khoá.' });
  }

  user.role = role;
  await user.save();
  await logAdminAction(req.userId, 'user.role', 'user', user.id, { role });
  emitToUser(user.id, 'account:role', { role });
  res.json({ user: adminUserToJson(user) });
});
