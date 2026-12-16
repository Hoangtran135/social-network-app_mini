import { Router } from 'express';
import mongoose from 'mongoose';
import { GroupEventModel } from '../../models/GroupEvent';
import { validate, createEventSchema, rsvpSchema } from '../../validation';
import { userToJson, getId, Doc } from '../../formatResponse';
import { isActiveMember, isGroupAdmin, emitToGroupMembers } from '../../groupRules';
import { withGroup, requireActive, requireAdmin } from './middleware';

/** Trạng thái tham gia sự kiện của người xem: sẽ đi / quan tâm / chưa chọn (null). */
function myRsvp(isGoing: boolean, isInterested: boolean) {
  if (isGoing) return 'going';
  if (isInterested) return 'interested';
  return null;
}

// Sự kiện của nhóm: xem (sắp diễn ra / đã qua), tạo (quản trị viên), bấm "Sẽ tham gia" / "Quan tâm" (thành viên), xoá.
// Mọi thay đổi báo realtime tới thành viên (group:updated, what = 'events') để tab Sự kiện đang mở tự cập nhật.

const GRACE_MS = 2 * 3_600_000; // sự kiện không có giờ kết thúc coi như kéo dài 2 giờ

const endOf = (e: Doc) => new Date(e.endsAt ?? new Date(e.startsAt).getTime() + GRACE_MS);

function eventToJson(e: Doc, viewerId: string) {
  const mine = (list: Doc[]) => list.some((u) => getId(u) === viewerId);
  return {
    id: getId(e),
    groupId: getId(e.group),
    title: e.title,
    description: e.description || '',
    location: e.location || '',
    startsAt: new Date(e.startsAt).toISOString(),
    endsAt: e.endsAt ? new Date(e.endsAt).toISOString() : undefined,
    creator: e.creator?.name ? userToJson(e.creator) : undefined,
    goingCount: e.going.length,
    interestedCount: e.interested.length,
    myStatus: myRsvp(mine(e.going), mine(e.interested)),
    ended: endOf(e) < new Date(),
  };
}

export function registerGroupEvents(router: Router) {
  /** Sự kiện của nhóm. ?scope=past → đã diễn ra (mới nhất trước); mặc định → sắp / đang diễn ra (gần nhất trước). Nhóm riêng tư chỉ thành viên xem được. */
  router.get('/:id/events', withGroup, async (req, res) => {
    const { group, membership } = res.locals;
    if (group.privacy === 'private' && !isActiveMember(membership)) return res.status(403).json({ error: 'Chỉ thành viên mới xem được sự kiện của nhóm.' });
    const past = req.query.scope === 'past';
    const events = await GroupEventModel.find({ group: group._id }).sort({ startsAt: past ? -1 : 1 }).limit(200).populate('creator');
    const shown = events.filter((e: Doc) => (endOf(e) < new Date()) === past).slice(0, 50);
    res.json({ events: shown.map((e: Doc) => eventToJson(e, req.userId)) });
  });

  /** Tạo sự kiện (quản trị viên): phải diễn ra trong tương lai, giờ kết thúc sau giờ bắt đầu. */
  router.post('/:id/events', withGroup, requireAdmin, validate(createEventSchema), async (req, res) => {
    const { group } = res.locals;
    const startsAt = new Date(req.body.startsAt);
    const endsAt = req.body.endsAt ? new Date(req.body.endsAt) : undefined;
    if (startsAt <= new Date()) return res.status(400).json({ error: 'Thời gian bắt đầu phải ở tương lai.' });
    if (endsAt && endsAt <= startsAt) return res.status(400).json({ error: 'Thời gian kết thúc phải sau thời gian bắt đầu.' });
    const event = await GroupEventModel.create({ ...req.body, startsAt, endsAt, group: group._id, creator: req.userId });
    await event.populate('creator');
    res.status(201).json({ event: eventToJson(event, req.userId) });
    await emitToGroupMembers(group.id, 'group:updated', { groupId: group.id, what: 'events' }, { exclude: req.userId });
  });

  /** Bấm "Sẽ tham gia" / "Quan tâm" / bỏ chọn ('none'). Mỗi người chỉ ở một trạng thái; cập nhật nguyên tử; sự kiện đã qua thì không đổi được. */
  router.post('/:id/events/:eventId/rsvp', withGroup, requireActive, validate(rsvpSchema), async (req, res) => {
    const { group } = res.locals;
    const event = await GroupEventModel.findOne({ _id: req.params.eventId, group: group._id });
    if (!event) return res.status(404).json({ error: 'Không tìm thấy sự kiện.' });
    if (endOf(event) < new Date()) return res.status(400).json({ error: 'Sự kiện đã kết thúc.' });
    const me = new mongoose.Types.ObjectId(req.userId);
    const { status } = req.body;
    const without = (field: string) => ({ $setDifference: [`$${field}`, [me]] });
    const withMe = (field: string) => ({ $setUnion: [without(field), [me]] });
    await GroupEventModel.updateOne(
      { _id: event._id },
      [{ $set: { going: { $cond: [{ $eq: [status, 'going'] }, withMe('going'), without('going')] }, interested: { $cond: [{ $eq: [status, 'interested'] }, withMe('interested'), without('interested')] } } }],
      { updatePipeline: true }
    );
    const fresh = await GroupEventModel.findById(event._id).populate('creator');
    res.json({ event: eventToJson(fresh, req.userId) });
    await emitToGroupMembers(group.id, 'group:updated', { groupId: group.id, what: 'events' }, { exclude: req.userId });
  });

  /** Xoá sự kiện (quản trị viên nhóm hoặc người tạo). */
  router.delete('/:id/events/:eventId', withGroup, requireActive, async (req, res) => {
    const { group, membership } = res.locals;
    const event = await GroupEventModel.findOne({ _id: req.params.eventId, group: group._id });
    if (!event) return res.status(404).json({ error: 'Không tìm thấy sự kiện.' });
    if (!isGroupAdmin(membership) && getId(event.creator) !== req.userId) return res.status(403).json({ error: 'Bạn không có quyền xoá sự kiện này.' });
    await event.deleteOne();
    res.json({ ok: true });
    await emitToGroupMembers(group.id, 'group:updated', { groupId: group.id, what: 'events' }, { exclude: req.userId });
  });
}
