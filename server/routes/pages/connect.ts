import { Router } from 'express';
import { ConversationModel } from '../../models/Conversation';
import { PageFollowModel } from '../../models/PageFollow';
import { NotificationModel } from '../../models/Notification';
import { validate, inviteToPageSchema } from '../../validation';
import { conversationToJson, getId, Doc } from '../../format';
import { pageRoleOf, pageTeamIds } from '../../rules/pageRules';
import { getBlockedIds, getFriendIds } from '../../rules/privacyRules';
import { CONVERSATION_POPULATE } from '../messages/helpers';
import { notifyAboutPage, withPage } from './helpers';

// Kết nối người xem với trang:
//   nhắn tin  — mở cuộc trò chuyện giữa mình và trang; cả đội quản lý trang cùng thấy và trả lời
//   mời bạn   — người theo dõi / người quản lý trang mời bạn bè theo dõi trang (gửi thông báo)

export const pageConnectRouter = Router();

const REINVITE_AFTER_MS = 7 * 86_400_000; // đã mời một người thì 7 ngày sau mới mời lại được

/** Mở cuộc trò chuyện với trang (chưa có thì tạo). Thành viên = mình + cả đội quản lý trang hiện tại. */
pageConnectRouter.post('/:id/message', withPage, async (req, res) => {
  const { page } = res.locals;
  const me = req.userId;
  if (pageRoleOf(page, me)) return res.status(400).json({ error: 'Bạn đang quản lý trang này, hãy trả lời tin nhắn trong hộp thư.' });

  const participants = [...new Set([me, ...pageTeamIds(page)])];
  let conversation = await ConversationModel.findOne({ page: page._id, customer: me });
  if (conversation) {
    conversation.participants = participants;
    await conversation.save();
  } else {
    conversation = await ConversationModel.create({
      isGroup: true,
      page: page._id,
      customer: me,
      name: page.name,
      avatar: page.avatar,
      participants,
    });
  }
  await conversation.populate(CONVERSATION_POPULATE);
  res.json({ conversation: conversationToJson(conversation) });
});

/** Mời bạn bè theo dõi trang. Bỏ qua người đã theo dõi, người trong đội quản lý, người có chặn nhau, người vừa được mời. */
pageConnectRouter.post('/:id/invites', withPage, validate(inviteToPageSchema), async (req, res) => {
  const { page, following } = res.locals;
  const me = req.userId;
  if (!following && !pageRoleOf(page, me)) return res.status(403).json({ error: 'Hãy theo dõi trang trước khi mời bạn bè.' });
  const [friendIds, blockedIds] = await Promise.all([getFriendIds(me), getBlockedIds(me)]);
  const wanted = [...new Set<string>(req.body.userIds)];
  if (wanted.some((id) => !friendIds.has(id))) return res.status(400).json({ error: 'Chỉ mời được bạn bè của bạn.' });

  const team = new Set(pageTeamIds(page));
  const [follows, recentInvites] = await Promise.all([
    PageFollowModel.find({ page: page._id, user: { $in: wanted } }).select('user'),
    NotificationModel.find({
      user: { $in: wanted },
      actor: me,
      targetType: 'page',
      targetId: page.id,
      content: /mời bạn theo dõi trang/,
      createdAt: { $gte: new Date(Date.now() - REINVITE_AFTER_MS) },
    }).select('user'),
  ]);
  const skip = new Set([...follows.map((f: Doc) => getId(f.user)), ...recentInvites.map((n: Doc) => getId(n.user))]);
  const toInvite = wanted.filter((id) => !skip.has(id) && !team.has(id) && !blockedIds.has(id));
  await Promise.all(toInvite.map((userId) => notifyAboutPage(page, userId, me, `đã mời bạn theo dõi trang "${page.name}".`)));
  res.json({ invitedCount: toInvite.length });
});
