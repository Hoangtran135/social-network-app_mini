import { Router } from 'express';
import { ReportModel } from '../models/Report';
import { PostModel } from '../models/Post';
import { CommentModel } from '../models/Comment';
import { GroupModel } from '../models/Group';
import { PageModel } from '../models/Page';
import { UserModel } from '../models/User';
import { requireAuth } from '../jwtAuth';
import { validate, createReportSchema } from '../validation';
import { emitToAdmins } from '../services/adminRealtime';
import { Doc, getId } from '../format';

// API báo cáo vi phạm (/api/reports): người dùng báo cáo bài viết / bình luận / người dùng / nhóm / trang cho quản trị hệ thống.

export const reportsRouter = Router();
reportsRouter.use(requireAuth);

const MAX_NAME_LENGTH = 80;
const DUPLICATE_KEY = 11000; // mã lỗi của MongoDB khi tạo trùng bản ghi "chỉ được có một"

/** Cắt bớt đoạn chữ quá dài và thêm dấu "…". */
function shorten(text: string) {
  return text.length > MAX_NAME_LENGTH ? `${text.slice(0, MAX_NAME_LENGTH)}…` : text;
}

type TargetType = 'post' | 'comment' | 'user' | 'group' | 'page';

/** Tìm thứ bị báo cáo. Trả về tên để hiển thị ở trang quản trị + chủ của nó (để chặn tự báo cáo); không tồn tại → null. */
async function findTarget(type: TargetType, id: string): Promise<{ name: string; ownerId: string } | null> {
  switch (type) {
    case 'post': {
      const post = await PostModel.findById(id).select('content author kind');
      if (!post) return null;
      const nameWithoutText = post.kind === 'reel' ? '[Reel]' : '[Bài viết không có chữ]';
      return { name: shorten(post.content || nameWithoutText), ownerId: getId(post.author) };
    }
    case 'comment': {
      const comment = await CommentModel.findById(id).select('content author');
      return comment && { name: shorten(comment.content || '[Ảnh]'), ownerId: getId(comment.author) };
    }
    case 'user': {
      const user = await UserModel.findById(id).select('name');
      return user && { name: user.name, ownerId: user.id };
    }
    case 'group': {
      const group = await GroupModel.findById(id).select('name owner');
      return group && { name: group.name, ownerId: getId(group.owner) };
    }
    case 'page': {
      const page = await PageModel.findById(id).select('name owner');
      return page && { name: page.name, ownerId: getId(page.owner) };
    }
  }
}

/** Gửi báo cáo. Mỗi người chỉ báo cáo một nội dung một lần. */
reportsRouter.post('/', validate(createReportSchema), async (req, res) => {
  const { targetType, targetId, reason, description } = req.body;
  const me = req.userId;
  const target = await findTarget(targetType, targetId);
  if (!target) return res.status(404).json({ error: 'Không tìm thấy nội dung cần báo cáo.' });
  if (target.ownerId === me) return res.status(400).json({ error: 'Bạn không thể báo cáo nội dung của chính mình.' });

  try {
    const report = await ReportModel.create({
      reporter: me,
      targetType,
      targetId,
      targetName: target.name,
      reason,
      description,
    });
    res.status(201).json({ ok: true });
    await emitToAdmins('report:new', { id: report.id, targetType, targetName: target.name });
  } catch (error) {
    // Chỉ bắt lỗi trùng khoá (đã báo cáo nội dung này rồi); lỗi khác ném tiếp cho bộ xử lý lỗi chung.
    if ((error as Doc).code !== DUPLICATE_KEY) throw error;
    res.status(409).json({ error: 'Bạn đã báo cáo nội dung này rồi. Quản trị viên sẽ xem xét sớm.' });
  }
});
