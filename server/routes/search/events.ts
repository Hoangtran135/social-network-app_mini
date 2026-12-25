import { GroupModel } from '../../models/Group';
import { GroupEventModel } from '../../models/GroupEvent';
import { getId, Doc } from '../../format';
import { eventToJson, endTimeOf } from '../../utils/events';
import { SearchContext } from './context';
import { bestFirst, MAX_CANDIDATES, POINTS, Ranked, textMatchScore } from './ranking';

// Tìm sự kiện theo tên, mô tả, địa điểm. Xem được: sự kiện của mọi trang, sự kiện của nhóm công khai hoặc nhóm mình đã tham gia.
// Sự kiện sắp diễn ra đứng trước sự kiện đã qua; sự kiện ở nhóm / trang của mình được cộng điểm.

/** Nơi tổ chức sự kiện (nhóm hoặc trang), để giao diện hiện tên + ảnh và dẫn link. */
function ownerOf(event: Doc) {
  const owner = event.group || event.page;
  return { type: event.group ? 'group' : 'page', id: getId(owner), name: owner.name, avatar: owner.avatar };
}

function scoreEvent(event: Doc, context: SearchContext): Ranked<{ event: ReturnType<typeof eventToJson>; owner: ReturnType<typeof ownerOf> }> {
  const reasons: string[] = [];
  let score = textMatchScore(event.title, context.query) + event.going.length + 0.5 * event.interested.length;
  const ended = endTimeOf(event) < new Date();
  if (!ended) score += 200; // sắp diễn ra luôn lên trước

  if (event.group && context.joinedGroupIds.has(getId(event.group))) {
    score += POINTS.myGroup;
    reasons.push('Trong nhóm của bạn');
  }
  if (event.page && context.followedPageIds.has(getId(event.page))) {
    score += POINTS.followedPage;
    reasons.push('Từ trang bạn theo dõi');
  }
  const friendsGoing = event.going.filter((user: Doc) => context.friendIds.has(getId(user))).length;
  if (friendsGoing > 0) {
    score += 10 * friendsGoing;
    reasons.push(`${friendsGoing} bạn bè sẽ tham gia`);
  }
  return { item: { event: eventToJson(event, context.me), owner: ownerOf(event) }, score, reasons };
}

export async function findEvents(context: SearchContext) {
  const visibleGroups = await GroupModel.find({ $or: [{ privacy: 'public' }, { _id: { $in: [...context.joinedGroupIds] } }] }).select('_id');
  const events: Doc[] = await GroupEventModel.find({
    $and: [
      { $or: [{ title: context.regex }, { description: context.regex }, { location: context.regex }] },
      { $or: [{ page: { $ne: null } }, { group: { $in: visibleGroups.map((group: Doc) => group._id) } }] },
    ],
  })
    .sort({ startsAt: -1 })
    .limit(MAX_CANDIDATES)
    .populate('creator')
    .populate('group', 'name avatar')
    .populate('page', 'name avatar');
  // Nhóm / trang đã bị xoá thì bỏ qua sự kiện mồ côi
  const withOwner = events.filter((event) => event.group || event.page);
  return withOwner.map((event) => scoreEvent(event, context)).sort(bestFirst);
}
