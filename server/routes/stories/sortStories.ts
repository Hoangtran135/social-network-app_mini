import { getId, Doc } from '../../format';
import { Closeness } from '../../recommend/closeness';

// THỨ TỰ STORY. Xếp theo NGƯỜI ĐĂNG (story của cùng một người luôn đứng liền nhau), ưu tiên lần lượt:
//   1. story của chính mình
//   2. người còn story mình CHƯA xem
//   3. người thân thiết hơn
//   4. người vừa đăng gần đây hơn
// Trong cùng một người: story mới hơn đứng trước.

/** Tóm tắt về một người đăng story. */
interface Owner {
  id: string;
  isMine: boolean;
  hasUnseen: boolean;
  closeness: number;
  newestTime: number;
}

function timeOf(story: Doc) {
  return new Date(story.createdAt).getTime();
}

function summarizeOwners(stories: Doc[], viewerId: string, closeness: Closeness) {
  const owners = new Map<string, Owner>();
  for (const story of stories) {
    const id = getId(story.user);
    const seenByMe = story.viewers.some((viewer: Doc) => getId(viewer.user) === viewerId);
    const owner = owners.get(id) ?? {
      id,
      isMine: id === viewerId,
      hasUnseen: false,
      closeness: closeness.get(id) ?? 0,
      newestTime: 0,
    };
    if (!seenByMe) owner.hasUnseen = true;
    owner.newestTime = Math.max(owner.newestTime, timeOf(story));
    owners.set(id, owner);
  }
  return owners;
}

/** Ai đứng trước? Số âm: a trước b. Số dương: b trước a. (Quy ước của hàm .sort trong JavaScript.) */
function compareOwners(a: Owner, b: Owner) {
  if (a.isMine !== b.isMine) return a.isMine ? -1 : 1;
  if (a.hasUnseen !== b.hasUnseen) return a.hasUnseen ? -1 : 1;
  if (a.closeness !== b.closeness) return b.closeness - a.closeness;
  if (a.newestTime !== b.newestTime) return b.newestTime - a.newestTime;
  return a.id < b.id ? -1 : 1; // hoà hết thì theo id, để thứ tự không nhảy lung tung mỗi lần tải
}

export function sortStories(stories: Doc[], viewerId: string, closeness: Closeness): Doc[] {
  const owners = summarizeOwners(stories, viewerId, closeness);
  return [...stories].sort((a, b) => {
    const ownerA = owners.get(getId(a.user))!;
    const ownerB = owners.get(getId(b.user))!;
    if (ownerA === ownerB) return timeOf(b) - timeOf(a);
    return compareOwners(ownerA, ownerB);
  });
}
