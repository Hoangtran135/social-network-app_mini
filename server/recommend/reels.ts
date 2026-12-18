import { FollowModel } from '../models/Follow';
import { UserModel } from '../models/User';
import { Doc, getId } from '../format';
import { getFriendIds } from '../rules/privacyRules';
import { Closeness, closenessLevel, getCloseness } from './closeness';
import { getInterestProfile, InterestProfile, interestMatch } from './profile';

// XẾP THỨ TỰ REELS. Điểm của một reel =
//   quan hệ với người đăng (tối đa 50) + thân thiết (tối đa 15) + hợp sở thích (20 cho mỗi chủ đề hợp) + độ mới (tối đa 30)
//   + tương tác (mỗi cảm xúc 2 điểm, mỗi bình luận 3 điểm, cộng thêm một chút theo lượt xem)

/** Những gì cần biết về người xem để chấm điểm. */
interface Viewer {
  id: string;
  friendIds: Set<string>;
  followingIds: Set<string>;
  closeness: Closeness;
  interests: InterestProfile;
}

async function loadViewer(viewerId: string): Promise<Viewer> {
  const user = await UserModel.findById(viewerId).select('interests');
  const [friendIds, follows, closeness, interests] = await Promise.all([
    getFriendIds(viewerId),
    FollowModel.find({ follower: viewerId }).select('following'),
    getCloseness(viewerId),
    getInterestProfile(viewerId, user?.interests),
  ]);
  const followingIds = new Set<string>(follows.map((follow: Doc) => getId(follow.following)));
  return { id: viewerId, friendIds, followingIds, closeness, interests };
}

/** Điểm quan hệ với người đăng: bạn bè 50, đang theo dõi 35, reel của chính mình 10, người lạ 0. */
function relationPoints(authorId: string, viewer: Viewer) {
  if (authorId === viewer.id) return 10;
  if (viewer.friendIds.has(authorId)) return 50;
  if (viewer.followingIds.has(authorId)) return 35;
  return 0;
}

function scoreReel(reel: Doc, viewer: Viewer, now: number) {
  const authorId = getId(reel.author);
  const ageDays = (now - new Date(reel.createdAt).getTime()) / (24 * 3_600_000);
  const freshness = Math.max(0, 30 - ageDays); // mới đăng ≈ 30 điểm, mỗi ngày giảm 1
  const closeness = 15 * closenessLevel(viewer.closeness, authorId);
  const interest = 20 * interestMatch(reel.topics, viewer.interests);
  const engagement = 2 * reel.reactions.length + 3 * reel.commentsCount + Math.log1p(reel.viewsCount);
  return relationPoints(authorId, viewer) + closeness + interest + freshness + engagement;
}

/** Xếp danh sách reel cho một người xem: hợp nhất đứng trước. */
export async function rankReels(viewerId: string, reels: Doc[]): Promise<Doc[]> {
  const viewer = await loadViewer(viewerId);
  const now = Date.now();
  const scored = reels.map((reel) => ({ reel, score: scoreReel(reel, viewer, now) }));
  scored.sort((a, b) => b.score - a.score);
  return scored.map(({ reel }) => reel);
}
