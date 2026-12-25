import { PageModel, PAGE_POPULATE } from '../../models/Page';
import { PageFollowModel } from '../../models/PageFollow';
import { pageToJson, getId, Doc } from '../../format';
import { SearchContext } from './context';
import { bestFirst, countBy, MAX_CANDIDATES, POINTS, pointsPerPerson, Ranked, textMatchScore } from './ranking';

function scorePage(page: Doc, friendCount: number, context: SearchContext): Ranked<ReturnType<typeof pageToJson>> {
  const json = pageToJson(page, context.me, context.followedPageIds.has(getId(page)));
  const reasons: string[] = [];
  let score = textMatchScore(page.name, context.query) + Math.log1p(page.followersCount || 0);

  if (json.myRole) {
    score += POINTS.managedPage;
    reasons.push('Bạn quản trị');
  } else if (json.isFollowing) {
    score += POINTS.followedPage;
    reasons.push('Đang theo dõi');
  }
  if (friendCount > 0) {
    score += pointsPerPerson(friendCount, POINTS.perFriendFollowingPage);
    reasons.push(`${friendCount} bạn bè theo dõi`);
  }
  return { item: json, score, reasons };
}

/** Tìm trang theo tên / mô tả. Trang mình theo dõi hoặc quản trị luôn được xét đủ; còn lại lấy tối đa 300 trang đông người theo dõi nhất. */
export async function findPages(context: SearchContext) {
  const matchesQuery = { $or: [{ name: context.regex }, { description: context.regex }] };
  const isMine = { $or: [{ _id: { $in: [...context.followedPageIds] } }, { owner: context.me }, { admins: context.me }, { editors: context.me }, { moderators: context.me }] };
  const isNotMine = { $nor: isMine.$or };
  const [myPages, otherPages] = await Promise.all([
    PageModel.find({ $and: [matchesQuery, isMine] }).populate(PAGE_POPULATE),
    PageModel.find({ $and: [matchesQuery, isNotMine] })
      .sort({ followersCount: -1 })
      .limit(MAX_CANDIDATES)
      .populate(PAGE_POPULATE),
  ]);
  const pages: Doc[] = [...myPages, ...otherPages];

  // Đếm số bạn bè đang theo dõi từng trang
  const friendFollows = await PageFollowModel.find({
    page: { $in: pages.map((page) => page._id) },
    user: { $in: [...context.friendIds] },
  }).select('page');
  const friendCounts = countBy(friendFollows, 'page');

  const ranked = pages.map((page) => scorePage(page, friendCounts.get(getId(page)) ?? 0, context));
  return ranked.sort(bestFirst);
}
