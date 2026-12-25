import { Router } from 'express';
import { GroupModel } from '../../models/Group';
import { GroupMemberModel, ROLE_RANK } from '../../models/GroupMember';
import { GroupReportModel } from '../../models/GroupReport';
import { PostModel } from '../../models/Post';
import { UserModel } from '../../models/User';
import { validate, createGroupSchema, updateGroupSchema } from '../../validation';
import { groupToJson, getId, Doc } from '../../format';
import { isGroupAdmin, emitToGroupMembers } from '../../rules/groupRules';
import { rankGroups } from '../../recommend';
import { removeGroup } from '../../services/contentRemoval';
import { TOPIC_IDS, topicsFor } from '../../utils/topics';
import { pageParams } from '../../utils/pagination';
import { containsRegex } from '../../utils/regex';
import { withGroup, requireAdmin, requireOwner } from './helpers';

// Nhóm: danh sách, gợi ý, tạo, xem, sửa, xoá.

export const groupCoreRouter = Router();

/** Nhóm gợi ý theo sở thích + bạn bè đã tham gia. Phải đặt trước '/:id', nếu không "suggested" sẽ bị hiểu là id của nhóm. */
groupCoreRouter.get('/suggested', async (req, res) => {
  const me = await UserModel.findById(req.userId).select('interests');
  const limit = Math.min(Number(req.query.limit) || 6, 20);
  const suggestions = await rankGroups(req.userId, me?.interests ?? [], limit);
  res.json({ groups: suggestions.map(({ item, reasons }) => ({ ...groupToJson(item, null), reasons })) });
});

/** Danh sách nhóm. ?scope=mine: nhóm mình đã tham gia; mặc định: nhóm chưa tham gia. Lọc theo tên bằng ?q=, theo chủ đề bằng ?topic=. */
groupCoreRouter.get('/', async (req, res) => {
  const me = req.userId;
  const { limit, skip } = pageParams(req.query, 30);
  const query = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const topic = String(req.query.topic);
  const onlyMine = req.query.scope === 'mine';

  // "Nhóm của tôi" = nhóm đang là thành viên; "Khám phá" = bỏ nhóm đang là thành viên và nhóm mình bị cấm
  const statuses = onlyMine ? ['active'] : ['active', 'banned'];
  const related = await GroupMemberModel.find({ user: me, status: { $in: statuses } }).select('group');
  const relatedIds = related.map((member: Doc) => member.group);
  const filter: Record<string, unknown> = { _id: onlyMine ? { $in: relatedIds } : { $nin: relatedIds } };
  if (query) filter.name = containsRegex(query);
  if (TOPIC_IDS.includes(topic)) filter.topics = topic;

  const newestFirst = { createdAt: -1 } as const;
  const biggestFirst = { membersCount: -1, createdAt: -1 } as const;
  const groups = await GroupModel.find(filter)
    .sort(onlyMine ? newestFirst : biggestFirst)
    .limit(limit)
    .skip(skip);

  // Kèm tư cách của mình trong từng nhóm để giao diện biết hiện nút "Tham gia" hay "Đang chờ duyệt"
  const memberships = await GroupMemberModel.find({ user: me, group: { $in: groups.map((group: Doc) => group._id) } });
  const myMembership = new Map(memberships.map((member: Doc) => [getId(member.group), member]));
  res.json({ groups: groups.map((group: Doc) => groupToJson(group, myMembership.get(getId(group)))) });
});

/** Tạo nhóm: người tạo là chủ nhóm và là thành viên đầu tiên. */
groupCoreRouter.post('/', validate(createGroupSchema), async (req, res) => {
  const { name, description, topics } = req.body;
  const group = await GroupModel.create({
    ...req.body,
    topics: topicsFor(`${name} ${description}`, topics),
    owner: req.userId,
    membersCount: 1,
  });
  const membership = await GroupMemberModel.create({
    group: group._id,
    user: req.userId,
    role: 'owner',
    rank: ROLE_RANK.owner,
    status: 'active',
  });
  res.json({ group: groupToJson(group, membership) });
});

/** Số việc đang chờ quản trị viên xử lý (hiện thành con số trên tab Quản trị). */
async function countPendingWork(group: Doc) {
  const [pendingMembersCount, pendingPostsCount, openReportsCount] = await Promise.all([
    GroupMemberModel.countDocuments({ group: group._id, status: 'pending' }),
    PostModel.countDocuments({ group: group._id, groupStatus: 'pending' }),
    GroupReportModel.countDocuments({ group: group._id, status: 'open' }),
  ]);
  return { pendingMembersCount, pendingPostsCount, openReportsCount };
}

/** Xem một nhóm. Quản trị viên được kèm số yêu cầu / bài / báo cáo đang chờ. */
groupCoreRouter.get('/:id', withGroup, async (_req, res) => {
  const { group, membership } = res.locals;
  const extra = isGroupAdmin(membership) ? await countPendingWork(group) : {};
  res.json({ group: groupToJson(group, membership, extra) });
});

/** Sửa nhóm (quản trị viên). Riêng việc đổi công khai ↔ riêng tư thì chỉ chủ nhóm làm được. */
groupCoreRouter.patch('/:id', withGroup, requireAdmin, validate(updateGroupSchema), async (req, res) => {
  const { group, membership } = res.locals;
  const { name, description, topics, privacy } = req.body;
  const changesPrivacy = privacy !== undefined && privacy !== group.privacy;
  if (changesPrivacy && membership.role !== 'owner') {
    return res.status(403).json({ error: 'Chỉ chủ nhóm mới được đổi quyền riêng tư của nhóm.' });
  }

  Object.assign(group, req.body);
  // Chủ đề được đoán từ tên + mô tả nên phải tính lại khi một trong hai thứ đổi
  if (name !== undefined || description !== undefined || topics !== undefined) {
    group.topics = topicsFor(`${group.name} ${group.description}`, topics);
  }
  await group.save();
  res.json({ group: groupToJson(group, membership) });
  // Thành viên đang mở trang nhóm thấy thông tin mới ngay
  await emitToGroupMembers(group.id, 'group:updated', { groupId: group.id }, { exclude: req.userId });
});

/** Xoá nhóm (chủ nhóm): xoá cả thành viên, bài viết, bình luận và báo cáo. */
groupCoreRouter.delete('/:id', withGroup, requireOwner, async (_req, res) => {
  await removeGroup(res.locals.group);
  res.json({ ok: true });
});
