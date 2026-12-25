import { Router } from 'express';
import { GroupMemberModel, ROLE_RANK } from '../../models/GroupMember';
import { PostModel } from '../../models/Post';
import { validate, setMemberRoleSchema, transferGroupSchema } from '../../validation';
import { memberToJson, Doc } from '../../format';
import { getBlockedIds } from '../../rules/privacyRules';
import { isGroupAdmin, isActiveMember } from '../../rules/groupRules';
import { pageParams } from '../../utils/pagination';
import { withGroup, requireAdmin, requireOwner, notifyGroup, changeMembersCount, removeFromGroupChat } from './helpers';

// Thành viên: danh sách, duyệt / từ chối yêu cầu, đuổi, đổi vai trò, chuyển quyền chủ nhóm.

export const groupMembersRouter = Router();

const REQUEST_NOT_FOUND = 'Không có yêu cầu tham gia từ người này.';
const MEMBER_NOT_FOUND = 'Không tìm thấy thành viên này trong nhóm.';

/** Tìm một thành viên đã được duyệt của nhóm (không có → null). */
function findActiveMember(group: Doc, userId: string) {
  return GroupMemberModel.findOne({ group: group._id, user: userId, status: 'active' });
}

/**
 * Danh sách thành viên, theo trang (?limit, ?skip; hasMore = còn trang sau). Nhóm riêng tư: chỉ thành viên xem được.
 * ?status=pending: các yêu cầu chờ duyệt kèm câu trả lời (chỉ quản trị viên).
 */
groupMembersRouter.get('/:id/members', withGroup, async (req, res) => {
  const { group, membership } = res.locals;
  const wantsPending = req.query.status === 'pending';
  if (wantsPending && !isGroupAdmin(membership)) {
    return res.status(403).json({ error: 'Chỉ quản trị viên nhóm mới có quyền này.' });
  }
  if (!wantsPending && group.privacy === 'private' && !isActiveMember(membership)) {
    return res.status(403).json({ error: 'Chỉ thành viên mới xem được danh sách thành viên.' });
  }

  const { limit, skip } = pageParams(req.query, 50);
  const blockedIds = await getBlockedIds(req.userId);
  const filter = { group: group._id, status: wantsPending ? 'pending' : 'active', user: { $nin: [...blockedIds] } };
  const [members, total] = await Promise.all([
    GroupMemberModel.find(filter).sort({ rank: 1, createdAt: 1, _id: 1 }).limit(limit).skip(skip).populate('user'),
    GroupMemberModel.countDocuments(filter),
  ]);
  const existing = members.filter((member: Doc) => member.user); // user rỗng = tài khoản đã bị xoá
  res.json({ members: existing.map((member: Doc) => memberToJson(member, wantsPending)), hasMore: skip + limit < total });
});

/** Duyệt yêu cầu tham gia (quản trị viên). */
groupMembersRouter.post('/:id/members/:userId/approve', withGroup, requireAdmin, async (req, res) => {
  const { group } = res.locals;
  const { userId } = req.params;
  // Điều kiện status = 'pending' nằm ngay trong lệnh cập nhật: hai quản trị viên bấm duyệt cùng lúc thì chỉ một lần thành công
  const request = { group: group._id, user: userId, status: 'pending' };
  const approved = await GroupMemberModel.findOneAndUpdate(request, { status: 'active' });
  if (!approved) return res.status(404).json({ error: REQUEST_NOT_FOUND });

  await changeMembersCount(group.id, 1);
  await notifyGroup(userId, req.userId, group, `đã chấp nhận yêu cầu tham gia nhóm "${group.name}" của bạn.`);
  res.json({ ok: true });
});

/** Từ chối yêu cầu tham gia (quản trị viên). */
groupMembersRouter.post('/:id/members/:userId/reject', withGroup, requireAdmin, async (req, res) => {
  const { group } = res.locals;
  const { userId } = req.params;
  const removed = await GroupMemberModel.findOneAndDelete({ group: group._id, user: userId, status: 'pending' });
  if (!removed) return res.status(404).json({ error: REQUEST_NOT_FOUND });

  await notifyGroup(userId, req.userId, group, `đã từ chối yêu cầu tham gia nhóm "${group.name}" của bạn.`);
  res.json({ ok: true });
});

/** Đuổi thành viên. Quản trị viên đuổi được thành viên thường; chỉ chủ nhóm đuổi được quản trị viên; không ai đuổi được chủ nhóm. */
groupMembersRouter.delete('/:id/members/:userId', withGroup, requireAdmin, async (req, res) => {
  const { group, membership } = res.locals;
  const { userId } = req.params;
  const target = await findActiveMember(group, userId);
  if (!target) return res.status(404).json({ error: MEMBER_NOT_FOUND });
  if (target.role === 'owner') return res.status(403).json({ error: 'Không thể xoá chủ nhóm.' });
  if (userId === req.userId) return res.status(400).json({ error: 'Bạn không thể tự xoá mình. Hãy dùng chức năng rời nhóm.' });
  if (target.role === 'admin' && membership.role !== 'owner') {
    return res.status(403).json({ error: 'Chỉ chủ nhóm mới xoá được quản trị viên.' });
  }

  const removed = await GroupMemberModel.findOneAndDelete({ _id: target._id });
  if (removed) {
    await changeMembersCount(group.id, -1);
    await PostModel.deleteMany({ group: group._id, author: userId, groupStatus: 'pending' });
    await removeFromGroupChat(group.id, userId);
    await notifyGroup(userId, req.userId, group, `đã xoá bạn khỏi nhóm "${group.name}".`);
  }
  res.json({ ok: true });
});

/** Đổi vai trò: quản trị viên ↔ thành viên (chỉ chủ nhóm). */
groupMembersRouter.patch('/:id/members/:userId', withGroup, requireOwner, validate(setMemberRoleSchema), async (req, res) => {
  const { group } = res.locals;
  const { userId } = req.params;
  const role: 'admin' | 'member' = req.body.role;
  const target = await findActiveMember(group, userId);
  if (!target) return res.status(404).json({ error: MEMBER_NOT_FOUND });
  if (target.role === 'owner') return res.status(400).json({ error: 'Không thể đổi vai trò của chủ nhóm.' });

  if (target.role !== role) {
    await GroupMemberModel.updateOne({ _id: target._id }, { role, rank: ROLE_RANK[role] });
    const content =
      role === 'admin'
        ? `đã chỉ định bạn làm quản trị viên nhóm "${group.name}".`
        : `đã gỡ quyền quản trị viên của bạn trong nhóm "${group.name}".`;
    await notifyGroup(userId, req.userId, group, content);
  }
  res.json({ ok: true });
});

/** Chuyển quyền chủ nhóm cho một thành viên khác; chủ cũ trở thành quản trị viên. */
groupMembersRouter.post('/:id/transfer', withGroup, requireOwner, validate(transferGroupSchema), async (req, res) => {
  const { group } = res.locals;
  const newOwnerId: string = req.body.userId;
  if (newOwnerId === req.userId) return res.status(400).json({ error: 'Bạn đã là chủ nhóm.' });
  const newOwner = await findActiveMember(group, newOwnerId);
  if (!newOwner) return res.status(404).json({ error: 'Người này chưa là thành viên của nhóm.' });

  await GroupMemberModel.updateOne({ _id: newOwner._id }, { role: 'owner', rank: ROLE_RANK.owner });
  await GroupMemberModel.updateOne({ group: group._id, user: req.userId }, { role: 'admin', rank: ROLE_RANK.admin });
  group.owner = newOwnerId;
  await group.save();
  await notifyGroup(newOwnerId, req.userId, group, `đã chuyển quyền chủ nhóm "${group.name}" cho bạn.`);
  res.json({ ok: true });
});
