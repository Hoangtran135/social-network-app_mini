import { Router } from 'express';
import { GroupModel } from '../../models/Group';
import { GroupMemberModel, ROLE_RANK } from '../../models/GroupMember';
import { PostModel } from '../../models/Post';
import { CommentModel } from '../../models/Comment';
import { ConversationModel } from '../../models/Conversation';
import { UserModel } from '../../models/User';
import { validate, inviteToGroupSchema } from '../../validation';
import { groupToJson, conversationToJson, userToJson, getId, Doc } from '../../format';
import { isActiveMember } from '../../rules/groupRules';
import { getBlockedIds, getFriendIds } from '../../rules/privacyRules';
import { withGroup, requireActive, requireAdmin, notifyGroup, changeMembersCount, removeFromGroupChat } from './helpers';

// Các chức năng thêm của nhóm:
//   lời mời     — thành viên mời bạn bè; người được mời đồng ý là vào nhóm luôn (không cần duyệt)
//   cấm         — quản trị viên cấm một người: bị đuổi khỏi nhóm và không xin vào / được mời lại được nữa
//   ảnh, hashtag — ảnh trong các bài của nhóm, các hashtag hay dùng nhất (để lọc bài)
//   thống kê    — số thành viên mới, bài viết, bình luận theo ngày, người đóng góp nhiều nhất (quản trị viên)
//   chat nhóm   — cuộc trò chuyện chung của mọi thành viên

export const groupExtrasRouter = Router();

const DAY_MS = 86_400_000;
const STATS_DAYS = 14;

/** Các lời mời vào nhóm mà mình chưa trả lời (mới nhất trước). Phải đặt trước '/:id' để "invites" không bị hiểu là id nhóm. */
groupExtrasRouter.get('/invites', async (req, res) => {
  const invites = await GroupMemberModel.find({ user: req.userId, status: 'invited' })
    .sort({ updatedAt: -1 })
    .populate('group')
    .populate('invitedBy');
  const valid = invites.filter((invite: Doc) => invite.group); // nhóm đã bị xoá thì bỏ qua
  res.json({
    invites: valid.map((invite: Doc) => ({
      group: groupToJson(invite.group, invite),
      invitedBy: invite.invitedBy ? userToJson(invite.invitedBy) : undefined,
      invitedAt: invite.updatedAt,
    })),
  });
});

/** Thành viên mời bạn bè vào nhóm. Bỏ qua người đã ở trong nhóm / đang chờ / đã được mời / bị cấm / có chặn nhau. */
groupExtrasRouter.post('/:id/invites', withGroup, requireActive, validate(inviteToGroupSchema), async (req, res) => {
  const { group } = res.locals;
  const me = req.userId;
  const [friendIds, blockedIds] = await Promise.all([getFriendIds(me), getBlockedIds(me)]);
  const wanted = [...new Set<string>(req.body.userIds)];
  if (wanted.some((id) => !friendIds.has(id))) return res.status(400).json({ error: 'Chỉ mời được bạn bè của bạn.' });

  const existing = await GroupMemberModel.find({ group: group._id, user: { $in: wanted } }).select('user');
  const existingIds = new Set(existing.map((member: Doc) => getId(member.user)));
  const toInvite = wanted.filter((id) => !existingIds.has(id) && !blockedIds.has(id));
  await GroupMemberModel.insertMany(
    toInvite.map((userId) => ({ group: group._id, user: userId, role: 'member', rank: ROLE_RANK.member, status: 'invited', invitedBy: me }))
  );
  await Promise.all(toInvite.map((userId) => notifyGroup(userId, me, group, `đã mời bạn tham gia nhóm "${group.name}".`)));
  res.json({ invitedCount: toInvite.length });
});

/** Đồng ý lời mời: vào nhóm luôn, không cần quản trị viên duyệt. */
groupExtrasRouter.post('/:id/invites/accept', withGroup, async (req, res) => {
  const { group, membership } = res.locals;
  if (membership?.status !== 'invited') return res.status(404).json({ error: 'Bạn không có lời mời vào nhóm này.' });
  // Điều kiện status = invited nằm trong lệnh cập nhật: bấm 2 lần cùng lúc thì chỉ tính một lần
  const accepted = await GroupMemberModel.findOneAndUpdate(
    { _id: membership._id, status: 'invited' },
    { status: 'active', $unset: { invitedBy: 1 } },
    { new: true }
  );
  if (accepted) {
    await changeMembersCount(group.id, 1);
    if (membership.invitedBy) await notifyGroup(getId(membership.invitedBy), req.userId, group, `đã nhận lời mời tham gia nhóm "${group.name}".`);
  }
  const fresh = await GroupModel.findById(group._id);
  res.json({ group: groupToJson(fresh, accepted) });
});

/** Từ chối lời mời. */
groupExtrasRouter.delete('/:id/invites', withGroup, async (req, res) => {
  const { membership } = res.locals;
  if (membership?.status !== 'invited') return res.status(404).json({ error: 'Bạn không có lời mời vào nhóm này.' });
  await GroupMemberModel.deleteOne({ _id: membership._id, status: 'invited' });
  res.json({ ok: true });
});

/** Cấm một người khỏi nhóm (quản trị viên). Đang là thành viên thì bị đuổi luôn. Không cấm được chủ nhóm / quản trị viên khác. */
groupExtrasRouter.post('/:id/bans/:userId', withGroup, requireAdmin, async (req, res) => {
  const { group } = res.locals;
  const { userId } = req.params;
  if (userId === req.userId) return res.status(400).json({ error: 'Bạn không thể tự cấm mình.' });
  if (!(await UserModel.exists({ _id: userId }))) return res.status(404).json({ error: 'Không tìm thấy người dùng.' });
  const target = await GroupMemberModel.findOne({ group: group._id, user: userId });
  if (target?.status === 'banned') return res.status(409).json({ error: 'Người này đã bị cấm khỏi nhóm.' });
  if (target && target.status === 'active' && target.role !== 'member') {
    return res.status(403).json({ error: 'Không thể cấm chủ nhóm hoặc quản trị viên.' });
  }

  const wasActive = target?.status === 'active';
  await GroupMemberModel.updateOne(
    { group: group._id, user: userId },
    { status: 'banned', role: 'member', rank: ROLE_RANK.member, answers: [], $unset: { invitedBy: 1 } },
    { upsert: true }
  );
  if (wasActive) {
    await changeMembersCount(group.id, -1);
    await PostModel.deleteMany({ group: group._id, author: userId, groupStatus: 'pending' });
    await removeFromGroupChat(group.id, userId);
  }
  res.json({ ok: true });
});

/** Danh sách người bị cấm (quản trị viên). */
groupExtrasRouter.get('/:id/bans', withGroup, requireAdmin, async (_req, res) => {
  const bans = await GroupMemberModel.find({ group: res.locals.group._id, status: 'banned' }).sort({ updatedAt: -1 }).populate('user');
  res.json({ users: bans.filter((ban: Doc) => ban.user).map((ban: Doc) => userToJson(ban.user)) });
});

/** Bỏ cấm: người đó lại có thể xin vào nhóm. */
groupExtrasRouter.delete('/:id/bans/:userId', withGroup, requireAdmin, async (req, res) => {
  const removed = await GroupMemberModel.findOneAndDelete({ group: res.locals.group._id, user: req.params.userId, status: 'banned' });
  if (!removed) return res.status(404).json({ error: 'Người này không bị cấm.' });
  res.json({ ok: true });
});

/** Người ngoài nhóm riêng tư không được xem nội dung bên trong. */
function canSeeContent(group: Doc, membership: Doc) {
  return group.privacy === 'public' || isActiveMember(membership);
}

/** Ảnh trong các bài đã duyệt của nhóm (mới nhất trước, tối đa 120 ảnh). */
groupExtrasRouter.get('/:id/photos', withGroup, async (req, res) => {
  const { group, membership } = res.locals;
  if (!canSeeContent(group, membership)) return res.status(403).json({ error: 'Chỉ thành viên mới xem được ảnh của nhóm.' });
  const blockedIds = await getBlockedIds(req.userId);
  const posts = await PostModel.find({
    group: group._id,
    groupStatus: 'approved',
    'images.0': { $exists: true },
    author: { $nin: [...blockedIds] },
  })
    .sort({ createdAt: -1 })
    .limit(60)
    .select('images');
  const photos = posts.flatMap((post: Doc) => post.images.map((url: string) => ({ url, postId: getId(post) })));
  res.json({ photos: photos.slice(0, 120) });
});

/** Các hashtag được dùng nhiều nhất trong nhóm (tối đa 12), để hiện thành các nút lọc bài. */
groupExtrasRouter.get('/:id/hashtags', withGroup, async (req, res) => {
  const { group, membership } = res.locals;
  if (!canSeeContent(group, membership)) return res.json({ hashtags: [] });
  const rows = await PostModel.aggregate([
    { $match: { group: group._id, groupStatus: 'approved' } },
    { $unwind: '$hashtags' },
    { $group: { _id: '$hashtags', count: { $sum: 1 } } },
    { $sort: { count: -1, _id: 1 } },
    { $limit: 12 },
  ]);
  res.json({ hashtags: rows.map((row: Doc) => ({ tag: row._id, count: row.count })) });
});

/** Ngày dạng "2026-12-26" theo giờ máy chủ, để gom số liệu theo ngày. */
function dayKey(date: Date) {
  return new Date(date.getTime() - date.getTimezoneOffset() * 60_000).toISOString().slice(0, 10);
}

/** Đếm số bản ghi theo từng ngày trong STATS_DAYS ngày gần nhất (ngày không có gì vẫn có mặt với số 0). */
function countByDay(dates: Date[], since: Date) {
  const counts = new Map<string, number>();
  for (let i = 0; i < STATS_DAYS; i++) counts.set(dayKey(new Date(since.getTime() + i * DAY_MS)), 0);
  for (const date of dates) {
    const key = dayKey(date);
    if (counts.has(key)) counts.set(key, (counts.get(key) ?? 0) + 1);
  }
  return [...counts].map(([day, count]) => ({ day, count }));
}

/** Thống kê nhóm cho quản trị viên: tổng quan + biểu đồ 14 ngày + 5 người đăng bài nhiều nhất. */
groupExtrasRouter.get('/:id/stats', withGroup, requireAdmin, async (_req, res) => {
  const { group } = res.locals;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const since = new Date(today.getTime() - (STATS_DAYS - 1) * DAY_MS);

  const [newMembers, posts, postIds] = await Promise.all([
    GroupMemberModel.find({ group: group._id, status: 'active', createdAt: { $gte: since } }).select('createdAt'),
    PostModel.find({ group: group._id, groupStatus: 'approved', createdAt: { $gte: since } }).select('createdAt'),
    PostModel.find({ group: group._id, groupStatus: 'approved' }).distinct('_id'),
  ]);
  const comments = await CommentModel.find({ post: { $in: postIds }, createdAt: { $gte: since } }).select('createdAt');
  const topRows = await PostModel.aggregate([
    { $match: { group: group._id, groupStatus: 'approved', createdAt: { $gte: since } } },
    { $group: { _id: '$author', posts: { $sum: 1 } } },
    { $sort: { posts: -1 } },
    { $limit: 5 },
    { $lookup: { from: 'users', localField: '_id', foreignField: '_id', as: 'user' } },
    { $unwind: '$user' },
  ]);

  res.json({
    days: STATS_DAYS,
    totals: {
      members: group.membersCount,
      newMembers: newMembers.length,
      posts: posts.length,
      comments: comments.length,
    },
    newMembersByDay: countByDay(newMembers.map((m: Doc) => m.createdAt), since),
    postsByDay: countByDay(posts.map((p: Doc) => p.createdAt), since),
    commentsByDay: countByDay(comments.map((c: Doc) => c.createdAt), since),
    topContributors: topRows.map((row: Doc) => ({ user: userToJson(row.user), posts: row.posts })),
  });
});

/**
 * Mở chat chung của nhóm (thành viên). Chưa có thì tạo; người gọi chưa có trong chat thì được thêm vào.
 * Thành viên rời / bị đuổi / bị cấm thì tự bị bỏ khỏi chat (removeFromGroupChat).
 */
groupExtrasRouter.post('/:id/chat', withGroup, requireActive, async (req, res) => {
  const { group } = res.locals;
  let conversation = await ConversationModel.findOne({ group: group._id });
  if (!conversation) {
    const memberIds = (await GroupMemberModel.find({ group: group._id, status: 'active' }).select('user')).map((m: Doc) => m.user);
    conversation = await ConversationModel.create({
      isGroup: true,
      group: group._id,
      name: group.name,
      avatar: group.avatar,
      participants: memberIds,
      createdBy: group.owner,
    });
  } else {
    await ConversationModel.updateOne({ _id: conversation._id }, { $addToSet: { participants: req.userId } });
    conversation = await ConversationModel.findById(conversation._id);
  }
  await conversation.populate('participants');
  res.json({ conversation: conversationToJson(conversation) });
});
