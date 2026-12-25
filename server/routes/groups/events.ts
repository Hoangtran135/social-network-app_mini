import { Router } from 'express';
import { GroupEventModel } from '../../models/GroupEvent';
import { validate, createEventSchema, rsvpSchema } from '../../validation';
import { getId, Doc } from '../../format';
import { isActiveMember, isGroupAdmin, emitToGroupMembers } from '../../rules/groupRules';
import { EVENT_NOT_FOUND, endTimeOf, eventTimeError, eventToJson, eventsFilter, rsvpUpdate } from '../../utils/events';
import { withGroup, requireActive, requireAdmin } from './helpers';

// Sự kiện của nhóm: xem, tạo (quản trị viên), bấm "Sẽ tham gia" / "Quan tâm" (thành viên), xoá.
// Phần dùng chung với sự kiện của trang nằm ở utils/events.ts.

export const groupEventsRouter = Router();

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
  const wantsPast = req.query.scope === 'past';
  const events = await GroupEventModel.find(eventsFilter({ group: group._id }, wantsPast))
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
  const timeError = eventTimeError(startsAt, endsAt);
  if (timeError) return res.status(400).json({ error: timeError });

  const event = await GroupEventModel.create({ ...req.body, startsAt, endsAt, group: group._id, creator: req.userId });
  await event.populate('creator');
  res.status(201).json({ event: eventToJson(event, req.userId) });
  await emitEventsChanged(group, req.userId);
});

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
