import { getId, Doc } from '../../format';
import { addTo } from '../../utils/counting';

// Cách chấm điểm kết quả tìm kiếm. Điểm quan hệ (35–100) lớn hơn điểm khớp từ khoá (tối đa 40) để người quen luôn lên trước.

export const POINTS = {
  // Người
  friend: 100,
  following: 70,
  perMutualFriend: 10,
  // Nhóm
  myGroup: 100,
  pendingGroup: 40,
  perFriendInGroup: 15,
  // Trang
  managedPage: 100,
  followedPage: 100,
  perFriendFollowingPage: 15,
  // Bài viết
  friendPost: 50,
  followingPost: 35,
  ownPost: 20,
  postInMyGroup: 40,
  postFromFollowedPage: 40,
};

/** Số ứng viên tối đa lấy từ DB cho mỗi loại trước khi xếp hạng. */
export const MAX_CANDIDATES = 300;

/** Một kết quả kèm điểm và các lý do hiển thị. */
export interface Ranked<T> {
  item: T;
  score: number;
  reasons: string[];
}

/** Dùng cho .sort(): điểm cao đứng trước. */
export function bestFirst(a: { score: number }, b: { score: number }) {
  return b.score - a.score;
}

/** Điểm khớp từ khoá: trùng hẳn > bắt đầu bằng từ khoá > có một từ bắt đầu bằng từ khoá > chỉ chứa từ khoá. */
export function textMatchScore(text: string, query: string) {
  const lowerText = text.toLowerCase();
  const lowerQuery = query.toLowerCase();
  if (lowerText === lowerQuery) return 40;
  if (lowerText.startsWith(lowerQuery)) return 25;
  const words = lowerText.split(/\s+/);
  if (words.some((word) => word.startsWith(lowerQuery))) return 12;
  return 0;
}

/** Điểm theo số người quen; chỉ tính tối đa 10 người để không lấn át các điểm khác. */
export function pointsPerPerson(count: number, pointsEach: number) {
  return Math.min(count, 10) * pointsEach;
}

/** Đếm xem mỗi id xuất hiện bao nhiêu lần ở trường `field`. Vd đếm số bạn bè trong từng nhóm. */
export function countBy(docs: Doc[], field: string) {
  const counts = new Map<string, number>();
  for (const doc of docs) addTo(counts, getId(doc[field]), 1);
  return counts;
}
