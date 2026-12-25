import { Router } from 'express';
import { GroupMemberModel, ROLE_RANK } from '../../models/GroupMember';
import { PostModel } from '../../models/Post';
import { validate, joinGroupSchema } from '../../validation';
import { groupToJson, getId } from '../../format';
import { isBlockedBetween } from '../../rules/privacyRules';
import { withGroup, notifyAdmins, changeMembersCount, removeFromGroupChat } from './helpers';

// Xin tham gia nhóm và rời nhóm.

export const groupJoinRouter = Router();

/** Xin tham gia. MỌI nhóm (kể cả công khai) đều chờ quản trị viên duyệt; nhóm có câu hỏi thì phải trả lời đủ. */
groupJoinRouter.post('/:id/join', withGroup, validate(joinGroupSchema), async (req, res) => {
  const { group, membership } = res.locals;
  const me = req.userId;
  if (membership?.status === 'active') return res.status(409).json({ error: 'Bạn đã là thành viên của nhóm này.' });
  if (membership?.status === 'banned') return res.status(403).json({ error: 'Bạn đã bị cấm tham gia nhóm này.' });
  if (membership?.status === 'invited') return res.status(409).json({ error: 'Bạn đã được mời vào nhóm này, hãy chấp nhận lời mời.' });
  if (membership) return res.status(409).json({ error: 'Bạn đã gửi yêu cầu tham gia, đang chờ duyệt.' });
  if (await isBlockedBetween(me, getId(group.owner))) return res.status(403).json({ error: 'Không thể tham gia nhóm này.' });

  const questions: string[] = group.joinQuestions || [];
  const answers: string[] = req.body.answers;
  const allAnswered = questions.every((_question, index) => answers[index]);
  if (questions.length > 0 && (!allAnswered || answers.length !== questions.length)) {
    return res.status(400).json({ error: 'Vui lòng trả lời tất cả câu hỏi trước khi xin tham gia.' });
  }

  const request = await GroupMemberModel.create({
    group: group._id,
    user: me,
    role: 'member',
    rank: ROLE_RANK.member,
    status: 'pending',
    answers: questions.map((question, index) => ({ question, answer: answers[index] })),
  });
  await notifyAdmins(group, me, `đã xin tham gia nhóm "${group.name}".`, 'join-requests');
  res.json({ group: groupToJson(group, request) });
});

/** Rời nhóm, hoặc huỷ yêu cầu tham gia đang chờ. Chủ nhóm không rời được (phải chuyển quyền hoặc xoá nhóm). */
groupJoinRouter.delete('/:id/join', withGroup, async (req, res) => {
  const { group, membership } = res.locals;
  if (!membership || membership.status === 'banned' || membership.status === 'invited') {
    return res.status(404).json({ error: 'Bạn chưa tham gia nhóm này.' });
  }
  if (membership.role === 'owner') {
    return res.status(400).json({ error: 'Chủ nhóm không thể rời nhóm. Hãy chuyển quyền chủ nhóm hoặc xoá nhóm.' });
  }

  // findOneAndDelete: nếu bấm 2 lần cùng lúc thì chỉ một lần xoá được → bộ đếm chỉ giảm một lần
  const removed = await GroupMemberModel.findOneAndDelete({ _id: membership._id });
  if (removed && membership.status === 'active') {
    await changeMembersCount(group.id, -1);
    await PostModel.deleteMany({ group: group._id, author: req.userId, groupStatus: 'pending' });
    await removeFromGroupChat(group.id, req.userId);
  }
  res.json({ ok: true });
});
