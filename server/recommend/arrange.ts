import { getId } from '../format';
import { InterestProfile, likedTopics } from './profile';
import type { ScoredPost } from './posts';

// SẮP LẠI danh sách bài đã chấm điểm. Nếu chỉ xếp theo điểm thì bảng tin dễ bị nhàm: 5 bài liền của cùng một người, hoặc toàn một chủ đề.
//   Bước 1 — đa dạng hoá: bài giống các bài vừa xếp (cùng người đăng / cùng chủ đề) bị trừ điểm tạm thời nên lùi xuống sau.
//   Bước 2 — khám phá: cứ 7 bài thì có 1 bài ngoài sở thích, để người xem không bị nhốt trong những gì mình đã thích ("bong bóng lọc").

const RECENT_WINDOW = 4; // so với 4 bài vừa xếp gần nhất
const SAME_AUTHOR_PENALTY = 0.8;
const SAME_TOPIC_PENALTY = 0.25;
const LOOK_AHEAD = 40; // mỗi lượt chỉ xét 40 bài điểm cao nhất còn lại (để nhanh)
const EXPLORE_EVERY = 7;

/** Điểm của một bài sau khi trừ phần giống với các bài vừa xếp. */
function adjustedScore(item: ScoredPost, recentItems: ScoredPost[]) {
  const authorId = getId(item.post.author);
  let score = item.score;
  for (const recent of recentItems) {
    const sameAuthor = getId(recent.post.author) === authorId;
    const sameTopic = recent.post.topics.some((topic: string) => item.post.topics.includes(topic));
    if (sameAuthor) score -= SAME_AUTHOR_PENALTY;
    if (sameTopic) score -= SAME_TOPIC_PENALTY;
  }
  return score;
}

/** Bước 1: lần lượt chọn bài có điểm (đã trừ phần trùng lặp) cao nhất. */
function diversify(sorted: ScoredPost[]): ScoredPost[] {
  const remaining = [...sorted];
  const result: ScoredPost[] = [];
  while (remaining.length > 0) {
    const recentItems = result.slice(-RECENT_WINDOW);
    let bestIndex = 0;
    let bestScore = -Infinity;
    remaining.slice(0, LOOK_AHEAD).forEach((item, index) => {
      const score = adjustedScore(item, recentItems);
      if (score > bestScore) {
        bestScore = score;
        bestIndex = index;
      }
    });
    const [chosen] = remaining.splice(bestIndex, 1); // lấy bài được chọn ra khỏi danh sách còn lại
    result.push(chosen);
  }
  return result;
}

/** Gắn nhãn "khám phá" cho một bài và đưa câu giải thích về khám phá lên đầu. */
function asExploration(item: ScoredPost): ScoredPost {
  const otherReasons = item.why.filter((reason) => reason !== 'Gợi ý chung dành cho bạn');
  return { ...item, exploration: true, why: ['Khám phá chủ đề mới ngoài sở thích của bạn', ...otherReasons] };
}

/** Bước 2: cứ vị trí thứ 7, 14, 21... thì đặt một bài có chủ đề ngoài sở thích (nếu còn). */
function addExploration(items: ScoredPost[], profile: InterestProfile): ScoredPost[] {
  const isOutsideInterests = ({ post }: ScoredPost) => post.topics.length > 0 && likedTopics(post.topics, profile).length === 0;
  const newTopicItems = items.filter(isOutsideInterests);
  const mainItems = items.filter((item) => !isOutsideInterests(item));

  const result: ScoredPost[] = [];
  while (mainItems.length > 0 || newTopicItems.length > 0) {
    const position = result.length + 1;
    const isExploreSlot = position % EXPLORE_EVERY === 0;
    if (isExploreSlot && newTopicItems.length > 0) result.push(asExploration(newTopicItems.shift()!));
    else if (mainItems.length > 0) result.push(mainItems.shift()!);
    else result.push(newTopicItems.shift()!); // hết bài chính → xếp nốt các bài còn lại như bài thường
  }
  return result;
}

/** Sắp lại danh sách đã xếp theo điểm. Người mới chưa có sở thích thì không có gì để "khám phá" nên bỏ qua bước 2. */
export function arrangePosts(sorted: ScoredPost[], profile: InterestProfile, isNewcomer: boolean): ScoredPost[] {
  const diverse = diversify(sorted);
  return isNewcomer ? diverse : addExploration(diverse, profile);
}
