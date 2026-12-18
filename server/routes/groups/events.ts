import { Router } from 'express';
import { GroupEventModel } from '../../models/GroupEvent';
import { validate, createEventSchema, rsvpSchema } from '../../validation';
import { userToJson, getId, Doc } from '../../format';
import { isActiveMember, isGroupAdmin, emitToGroupMembers } from '../../rules/groupRules';
import { withGroup, requireActive, requireAdmin } from './helpers';

// Sự kiện của nhóm: xem, tạo (quản trị viên), bấm "Sẽ tham gia" / "Quan tâm" (thành viên), xoá.

export const groupEventsRouter = Router();

const EVENT_NOT_FOUND = 'Không tìm thấy sự kiện.';
const DEFAULT_DURATION_MS = 2 * 3_600_000; // sự kiện không ghi giờ kết thúc thì coi như kéo dài 2 giờ

/** Thời điểm sự kiện kết thúc. */
function endTimeOf(event: Doc) {
  if (event.endsAt) return new Date(event.endsAt);
  return new Date(new Date(event.startsAt).getTime() + DEFAULT_DURATION_MS);
}

/** Lựa chọn của người xem: sẽ đi / quan tâm / chưa chọn (null). */
function myStatus(event: Doc, viewerId: string) {
  const includesMe = (users: Doc[]) => users.some((user) => getId(user) === viewerId);
  if (includesMe(event.going)) return 'going';
  if (includesMe(event.interested)) return 'interested';
  return null;
}

function eventToJson(event: Doc, viewerId: string) {
  return {
    id: getId(event),
    groupId: getId(event.group),
    title: event.title,
    description: event.description || '',
    location: event.location || '',
    startsAt: new Date(event.startsAt).toISOString(),
    endsAt: event.endsAt ? new Date(event.endsAt).toISOString() : undefined,
    creator: event.creator?.name ? userToJson(event.creator) : undefined,
    goingCount: event.going.length,
    interestedCount: event.interested.length,
    myStatus: myStatus(event, viewerId),
    ended: endTimeOf(event) < new Date(),
  };
}

/** Báo cho các thành viên khác để tab Sự kiện đang mở tự cập nhật. */
function emitEventsChanged(group: Doc, actorId: string) {
  return emitToGroupMembers(group.id, 'group:updated', { groupId: group.id, what: 'events' }, { exclude: actorId });
}

/** Sự kiện của nhóm: sắp / đang diễn ra (gần nhất trước), hoặc ?scope=past: đã diễn ra (mới nhất trước). */
groupEventsRouter.get('/:id/events', withGroup, async (req, res) => {
  const { group, membership } = res.locals;
  if (group.privacy === 'private' && !isActiveMember(membership)) {
    return res.status(403).json({ error: 'Chỉ thành viên mới xem được sự kiện của nhóm.' });
  }

  // "Đã kết thúc" viết bằng truy vấn, cùng quy tắc với endTimeOf: không có giờ kết thúc thì tính giờ bắt đầu + 2 giờ
  const now = Date.now();
  const hasEnded = [
    { endsAt: { $lt: new Date(now) } },
    { endsAt: null, startsAt: { $lt: new Date(now - DEFAULT_DURATION_MS) } },
  ];
  const wantsPast = req.query.scope === 'past';
  const filter = wantsPast ? { group: group._id, $or: hasEnded } : { group: group._id, $nor: hasEnded };
  const events = await GroupEventModel.find(filter)
    .sort({ startsAt: wantsPast ? -1 : 1 })
    .limit(50)
    .populate('creator');
  res.json({ events: events.map((event: Doc) => eventToJson(event, req.userId)) });
});

/** Tạo sự kiện (quản trị viên): phải ở tương lai, giờ kết thúc sau giờ bắt đầu. */
groupEventsRouter.post('/:id/events', withGroup, requireAdmin, validate(createEventSchema), async (req, res) => {
  const { group } = res.locals;
  const startsAt = new Date(req.body.startsAt);
  const endsAt = req.body.endsAt ? new Date(req.body.endsAt) : undefined;
  if (startsAt <= new Date()) return res.status(400).json({ error: 'Thời gian bắt đầu phải ở tương lai.' });
  if (endsAt && endsAt <= startsAt) return res.status(400).json({ error: 'Thời gian kết thúc phải sau thời gian bắt đầu.' });

  const event = await GroupEventModel.create({ ...req.body, startsAt, endsAt, group: group._id, creator: req.userId });
  await event.populate('creator');
  res.status(201).json({ event: eventToJson(event, req.userId) });
  await emitEventsChanged(group, req.userId);
});

/** Thay đổi cần ghi vào DB cho từng lựa chọn: thêm mình vào danh sách này thì phải gỡ khỏi danh sách kia. */
function rsvpUpdate(status: 'going' | 'interested' | 'none', me: string) {
  if (status === 'going') return { $addToSet: { going: me }, $pull: { interested: me } };
  if (status === 'interested') return { $addToSet: { interested: me }, $pull: { going: me } };
  return { $pull: { going: me, interested: me } };
}

/** Bấm "Sẽ tham gia" / "Quan tâm" / bỏ chọn ('none'). Sự kiện đã qua thì không đổi được. */
groupEventsRouter.post('/:id/events/:eventId/rsvp', withGroup, requireActive, validate(rsvpSchema), async (req, res) => {
  const { group } = res.locals;
  const event = await GroupEventModel.findOne({ _id: req.params.eventId, group: group._id });
  if (!event) return res.status(404).json({ error: EVENT_NOT_FOUND });
  if (endTimeOf(event) < new Date()) return res.status(400).json({ error: 'Sự kiện đã kết thúc.' });

  await GroupEventModel.updateOne({ _id: event._id }, rsvpUpdate(req.body.status, req.userId));
  const updated = await GroupEventModel.findById(event._id).populate('creator');
  res.json({ event: eventToJson(updated, req.userId) });
  await emitEventsChanged(group, req.userId);
});

/** Xoá sự kiện (quản trị viên nhóm hoặc người tạo). */
groupEventsRouter.delete('/:id/events/:eventId', withGroup, requireActive, async (req, res) => {
  const { group, membership } = res.locals;
  const event = await GroupEventModel.findOne({ _id: req.params.eventId, group: group._id });
  if (!event) return res.status(404).json({ error: EVENT_NOT_FOUND });
  const isCreator = getId(event.creator) === req.userId;
  if (!isCreator && !isGroupAdmin(membership)) return res.status(403).json({ error: 'Bạn không có quyền xoá sự kiện này.' });

  await event.deleteOne();
  res.json({ ok: true });
  await emitEventsChanged(group, req.userId);
});
