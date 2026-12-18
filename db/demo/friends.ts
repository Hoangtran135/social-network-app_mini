// Bước 2 của dữ liệu demo: quan hệ bạn bè, theo dõi và lời mời kết bạn đang chờ.
import { FriendRequestModel } from '../../server/models/FriendRequest';
import { FriendshipModel } from '../../server/models/Friendship';
import { FollowModel } from '../../server/models/Follow';
import { DAY, HOUR, SeedUser, ago, randInt } from './helpers';
import { People } from './users';

/** Một cặp bạn bè: [người A, người B]. */
export type FriendPair = [SeedUser, SeedUser];

/** Danh sách các cặp bạn bè (tài khoản demo "hoang" có nhiều bạn nhất). */
function listFriendPairs(people: People): FriendPair[] {
  const { hoang, bao, cam, duy, ha, khoa, linh, phuc, tung, maianh, nam, ngoc } = people;
  return [
    [hoang, bao], [hoang, cam], [hoang, duy], [hoang, khoa], [hoang, phuc], [hoang, maianh], [hoang, ngoc],
    [bao, cam], [bao, duy], [bao, phuc], [bao, nam],
    [cam, ha], [cam, linh], [cam, maianh],
    [duy, khoa], [duy, phuc], [duy, tung],
    [ha, linh], [ha, tung], [ha, ngoc],
    [khoa, nam],
    [linh, nam], [linh, ngoc],
    [phuc, maianh],
    [tung, maianh],
    [nam, ngoc],
  ];
}

/** Lưu bạn bè + theo dõi + lời mời kết bạn; trả về các cặp bạn bè để bước sau dùng. */
export async function createFriendships(people: People): Promise<FriendPair[]> {
  const friendPairs = listFriendPairs(people);

  const friendships = friendPairs.map(([a, b]) => ({ userA: a._id, userB: b._id, createdAt: ago(randInt(30, 900) * DAY) }));
  await FriendshipModel.insertMany(friendships);

  // Quy tắc của app: kết bạn = tự động theo dõi nhau (giống route chấp nhận lời mời), nên mỗi cặp có theo dõi 2 chiều
  const follows = [];
  for (const [a, b] of friendPairs) {
    follows.push({ follower: a._id, following: b._id });
    follows.push({ follower: b._id, following: a._id });
  }
  await FollowModel.insertMany(follows);

  // Lời mời kết bạn đang chờ (để tài khoản demo có lời mời cần xử lý)
  const { hoang, ha, linh, phuc, tung, nam } = people;
  await FriendRequestModel.insertMany([
    { sender: linh._id, receiver: hoang._id, createdAt: ago(5 * HOUR) },
    { sender: tung._id, receiver: hoang._id, createdAt: ago(26 * HOUR) },
    { sender: hoang._id, receiver: nam._id, createdAt: ago(3 * DAY) },
    { sender: phuc._id, receiver: ha._id, createdAt: ago(20 * HOUR) },
  ]);

  return friendPairs;
}

/** Tất cả bạn bè của `user` (người còn lại trong mỗi cặp có `user`). */
export function friendsOf(user: SeedUser, friendPairs: FriendPair[]) {
  const userId = String(user._id);
  const friends: SeedUser[] = [];
  for (const [a, b] of friendPairs) {
    if (String(a._id) === userId) friends.push(b);
    if (String(b._id) === userId) friends.push(a);
  }
  return friends;
}
