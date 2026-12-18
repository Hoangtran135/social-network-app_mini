import { FollowModel } from '../../models/Follow';
import { GroupMemberModel } from '../../models/GroupMember';
import { PageFollowModel } from '../../models/PageFollow';
import { getId, Doc } from '../../format';
import { getFriendAndBlockedIds } from '../../rules/privacyRules';
import { containsRegex } from '../../utils/regex';

/** Mọi thứ cần biết về người đang tìm, lấy một lần rồi dùng chung cho cả 4 loại kết quả. */
export interface SearchContext {
  me: string;
  query: string;
  regex: RegExp; // "có chứa từ khoá", không phân biệt hoa thường
  friendIds: Set<string>;
  blockedIds: Set<string>;
  followingIds: Set<string>;
  memberships: Map<string, Doc>; // id nhóm → tư cách thành viên của mình (đã tham gia hoặc đang chờ duyệt)
  joinedGroupIds: Set<string>;
  followedPageIds: Set<string>;
}

export async function loadSearchContext(me: string, query: string): Promise<SearchContext> {
  const [{ friendIds, blockedIds }, follows, memberships, pageFollows] = await Promise.all([
    getFriendAndBlockedIds(me),
    FollowModel.find({ follower: me }).select('following'),
    GroupMemberModel.find({ user: me }).select('group status'),
    PageFollowModel.find({ user: me }).select('page'),
  ]);
  const joined = memberships.filter((member: Doc) => member.status === 'active');
  return {
    me,
    query,
    regex: containsRegex(query),
    friendIds,
    blockedIds,
    followingIds: new Set(follows.map((follow: Doc) => getId(follow.following))),
    memberships: new Map(memberships.map((member: Doc) => [getId(member.group), member])),
    joinedGroupIds: new Set(joined.map((member: Doc) => getId(member.group))),
    followedPageIds: new Set(pageFollows.map((follow: Doc) => getId(follow.page))),
  };
}
