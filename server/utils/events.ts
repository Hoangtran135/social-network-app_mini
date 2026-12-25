import { userToJson, getId, Doc } from '../format';

// Phần dùng chung của sự kiện nhóm (routes/groups/events.ts) và sự kiện trang (routes/pages/events.ts).

export const EVENT_NOT_FOUND = 'Không tìm thấy sự kiện.';
const DEFAULT_DURATION_MS = 2 * 3_600_000; // sự kiện không ghi giờ kết thúc thì coi như kéo dài 2 giờ

/** Thời điểm sự kiện kết thúc. */
export function endTimeOf(event: Doc) {
  if (event.endsAt) return new Date(event.endsAt);
  return new Date(new Date(event.startsAt).getTime() + DEFAULT_DURATION_MS);
}

/**
 * Điều kiện truy vấn sự kiện của `owner` (vd { group: id } hoặc { page: id }):
 * sắp / đang diễn ra, hoặc wantsPast = true: đã kết thúc.
 * "Đã kết thúc" cùng quy tắc với endTimeOf: không có giờ kết thúc thì tính giờ bắt đầu + 2 giờ.
 */
export function eventsFilter(owner: Record<string, unknown>, wantsPast: boolean) {
  const now = Date.now();
  const hasEnded = [
    { endsAt: { $lt: new Date(now) } },
    { endsAt: null, startsAt: { $lt: new Date(now - DEFAULT_DURATION_MS) } },
  ];
  if (wantsPast) return { ...owner, $or: hasEnded };
  return { ...owner, $nor: hasEnded };
}

/** Lựa chọn của người xem: sẽ đi / quan tâm / chưa chọn (null). */
function myStatus(event: Doc, viewerId: string) {
  const includesMe = (users: Doc[]) => users.some((user) => getId(user) === viewerId);
  if (includesMe(event.going)) return 'going';
  if (includesMe(event.interested)) return 'interested';
  return null;
}

export function eventToJson(event: Doc, viewerId: string) {
  return {
    id: getId(event),
    groupId: event.group ? getId(event.group) : undefined,
    pageId: event.page ? getId(event.page) : undefined,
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

/** Kiểm tra giờ của sự kiện mới. Trả về câu báo lỗi, hoặc '' nếu hợp lệ. */
export function eventTimeError(startsAt: Date, endsAt?: Date) {
  if (startsAt <= new Date()) return 'Thời gian bắt đầu phải ở tương lai.';
  if (endsAt && endsAt <= startsAt) return 'Thời gian kết thúc phải sau thời gian bắt đầu.';
  return '';
}

/** Thay đổi cần ghi vào DB cho từng lựa chọn: thêm mình vào danh sách này thì phải gỡ khỏi danh sách kia. */
export function rsvpUpdate(status: 'going' | 'interested' | 'none', me: string) {
  if (status === 'going') return { $addToSet: { going: me }, $pull: { interested: me } };
  if (status === 'interested') return { $addToSet: { interested: me }, $pull: { going: me } };
  return { $pull: { going: me, interested: me } };
}
