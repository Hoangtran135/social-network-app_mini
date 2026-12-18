import { Router } from 'express';
import { PostModel } from '../../models/Post';
import { GroupReportModel } from '../../models/GroupReport';
import { validate, reportGroupPostSchema, resolveReportSchema } from '../../validation';
import { reportToJson, getId, Doc } from '../../format';
import { emitToGroupMembers } from '../../rules/groupRules';
import { POPULATE, POST_NOT_FOUND } from '../posts/helpers';
import { withGroup, requireActive, requireAdmin, notifyGroup, notifyAdmins, removePost } from './helpers';

// Báo cáo bài viết trong nhóm: thành viên báo cáo; quản trị viên xem rồi bỏ qua hoặc xoá bài.

export const groupReportsRouter = Router();

/** Báo cáo một bài cho quản trị viên. Không báo cáo được bài của mình; mỗi người báo cáo một bài một lần. */
groupReportsRouter.post(
  '/:id/posts/:postId/report',
  withGroup,
  requireActive,
  validate(reportGroupPostSchema),
  async (req, res) => {
    const { group } = res.locals;
    const me = req.userId;
    const post = await PostModel.findOne({ _id: req.params.postId, group: group._id, groupStatus: 'approved' });
    if (!post) return res.status(404).json({ error: POST_NOT_FOUND });
    if (getId(post.author) === me) return res.status(400).json({ error: 'Bạn không thể báo cáo bài viết của chính mình.' });

    // Báo cáo lần hai sẽ vi phạm ràng buộc "chỉ một báo cáo" của MongoDB → errorHandler ở app.ts trả lỗi 409
    await GroupReportModel.create({ group: group._id, post: post._id, reporter: me, reason: req.body.reason });
    await notifyAdmins(group, me, `đã báo cáo một bài viết trong nhóm "${group.name}".`, 'reports');
    res.json({ ok: true });
  }
);

/** Các báo cáo chưa xử lý (quản trị viên). */
groupReportsRouter.get('/:id/reports', withGroup, requireAdmin, async (_req, res) => {
  const reports = await GroupReportModel.find({ group: res.locals.group._id, status: 'open' })
    .sort({ createdAt: -1 })
    .limit(100)
    .populate('reporter')
    .populate({ path: 'post', populate: POPULATE });
  const withPost = reports.filter((report: Doc) => report.post); // bỏ báo cáo mà bài đã bị xoá
  res.json({ reports: withPost.map(reportToJson) });
});

/** Xử lý báo cáo (quản trị viên): bỏ qua, hoặc xoá bài bị báo cáo. */
groupReportsRouter.post(
  '/:id/reports/:reportId/resolve',
  withGroup,
  requireAdmin,
  validate(resolveReportSchema),
  async (req, res) => {
    const { group } = res.locals;
    const me = req.userId;
    const report = await GroupReportModel.findOne({ _id: req.params.reportId, group: group._id, status: 'open' });
    if (!report) return res.status(404).json({ error: 'Không tìm thấy báo cáo.' });

    if (req.body.action === 'dismiss') {
      await GroupReportModel.updateOne({ _id: report._id }, { status: 'resolved' });
      return res.json({ ok: true });
    }

    const post = await PostModel.findById(report.post);
    if (post) {
      const authorId = getId(post.author);
      await removePost(post); // xoá luôn mọi báo cáo về bài này
      if (authorId !== me) await notifyGroup(authorId, me, group, `đã xoá bài viết của bạn khỏi nhóm "${group.name}" do bị báo cáo.`);
      await emitToGroupMembers(group.id, 'post:delete', { postId: post.id }, { exclude: me });
    }
    await GroupReportModel.deleteOne({ _id: report._id }); // trường hợp bài đã bị xoá từ trước
    res.json({ ok: true });
  }
);
