import { Router } from 'express';
import { GroupEventModel } from '../../models/GroupEvent';
import { validate, createEventSchema, rsvpSchema } from '../../validation';
import { getId, Doc } from '../../format';
import { isEditorOf } from '../../rules/pageRules';
import { emitToUsers } from '../../socketServer';
import { PageFollowModel } from '../../models/PageFollow';
import { EVENT_NOT_FOUND, endTimeOf, eventTimeError, eventToJson, eventsFilter, rsvpUpdate } from '../../utils/events';
import { requirePageEditor, withPage } from './helpers';

// Sự kiện của trang: ai cũng xem và bấm "Sẽ tham gia" / "Quan tâm" được (trang luôn công khai);
// chủ trang, quản trị viên, biên tập viên tạo và xoá. Tạo xong thì báo cho người theo dõi trang.
// Phần dùng chung với sự kiện của nhóm nằm ở utils/events.ts.

export const pageEventsRouter = Router();

/** Sự kiện của trang: sắp / đang diễn ra (gần nhất trước), hoặc ?scope=past: đã diễn ra (mới nhất trước). */
pageEventsRouter.get('/:id/events', withPage, async (req, res) => {
  const wantsPast = req.query.scope === 'past';
  const events = await GroupEventModel.find(eventsFilter({ page: res.locals.page._id }, wantsPast))
    .sort({ startsAt: wantsPast ? -1 : 1 })
    .limit(50)
    .populate('creator');
  res.json({ events: events.map((event: Doc) => eventToJson(event, req.userId)) });
});

/** Tạo sự kiện: phải ở tương lai, giờ kết thúc sau giờ bắt đầu. Người theo dõi trang đang mở trang sẽ tự thấy. */
pageEventsRouter.post('/:id/events', withPage, requirePageEditor, validate(createEventSchema), async (req, res) => {
  const { page } = res.locals;
  const startsAt = new Date(req.body.startsAt);
  const endsAt = req.body.endsAt ? new Date(req.body.endsAt) : undefined;
  const timeError = eventTimeError(startsAt, endsAt);
  if (timeError) return res.status(400).json({ error: timeError });

  const event = await GroupEventModel.create({ ...req.body, startsAt, endsAt, page: page._id, creator: req.userId });
  await event.populate('creator');
  res.status(201).json({ event: eventToJson(event, req.userId) });
  const followers = await PageFollowModel.find({ page: page._id }).select('user');
  emitToUsers(
    followers.map((follow: Doc) => getId(follow.user)).filter((id: string) => id !== req.userId),
    'page:changed',
    { pageId: page.id, what: 'events' }
  );
});

/** Bấm "Sẽ tham gia" / "Quan tâm" / bỏ chọn ('none'). Sự kiện đã qua thì không đổi được. */
pageEventsRouter.post('/:id/events/:eventId/rsvp', withPage, validate(rsvpSchema), async (req, res) => {
  const event = await GroupEventModel.findOne({ _id: req.params.eventId, page: res.locals.page._id });
  if (!event) return res.status(404).json({ error: EVENT_NOT_FOUND });
  if (endTimeOf(event) < new Date()) return res.status(400).json({ error: 'Sự kiện đã kết thúc.' });

  await GroupEventModel.updateOne({ _id: event._id }, rsvpUpdate(req.body.status, req.userId));
  const updated = await GroupEventModel.findById(event._id).populate('creator');
  res.json({ event: eventToJson(updated, req.userId) });
});

/** Xoá sự kiện (người tạo, hoặc chủ trang / quản trị viên / biên tập viên). */
pageEventsRouter.delete('/:id/events/:eventId', withPage, async (req, res) => {
  const { page } = res.locals;
  const event = await GroupEventModel.findOne({ _id: req.params.eventId, page: page._id });
  if (!event) return res.status(404).json({ error: EVENT_NOT_FOUND });
  const isCreator = getId(event.creator) === req.userId;
  if (!isCreator && !isEditorOf(page, req.userId)) return res.status(403).json({ error: 'Bạn không có quyền xoá sự kiện này.' });

  await event.deleteOne();
  res.json({ ok: true });
});
