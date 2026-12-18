// Bước 1–2 của dữ liệu lớn: 500 tài khoản, rồi bạn bè và lượt theo dõi ngẫu nhiên giữa họ.
import bcrypt from 'bcryptjs';
import { UserModel } from '../../server/models/User';
import { FriendshipModel } from '../../server/models/Friendship';
import { FollowModel } from '../../server/models/Follow';
import { TOPIC_IDS } from '../../server/utils/topics';
import { PURPOSES } from '../../server/validation';
import { chance, daysAgo, pick, randInt, sample } from '../seed-random';
import { CITIES, FIRST, LAST, MIDDLE, TOPICS, WORKPLACES } from '../seed-content';
import { Id, PASSWORD, USERS, insertInBatches, log } from './helpers';

/** Kết quả bước tạo tài khoản: danh sách id (theo thứ tự) + bảng tra id → tên và id → sở thích. */
export type BulkUsers = { ids: Id[]; names: Map<string, string>; interests: Map<string, string[]> };

/** Tạo 500 tài khoản "bulk0001" ... "bulk0500". */
export async function createUsers(): Promise<BulkUsers> {
  const passwordHash = await bcrypt.hash(PASSWORD, 10); // băm MỘT lần dùng cho cả 500 tài khoản

  const docs = [];
  for (let i = 0; i < USERS; i++) {
    const number = String(i + 1).padStart(4, '0'); // 1 → "0001"
    const middleName = pick(MIDDLE);
    const firstName = FIRST[(i * 7 + randInt(0, 5)) % FIRST.length];
    docs.push({
      name: `${LAST[i % LAST.length]} ${middleName} ${firstName}`,
      username: `bulk${number}`,
      email: `bulk${number}@seed.local`,
      passwordHash,
      avatar: `https://api.dicebear.com/7.x/avataaars/svg?seed=bulk${number}`,
      bio: `Thích ${pick(TOPICS)} và ${pick(TOPICS)}.`,
      workplace: pick(WORKPLACES),
      location: pick(CITIES),
      joinDate: daysAgo(900),
      isOnline: chance(0.1),
      // Câu hỏi lúc đăng ký: 2–4 chủ đề quan tâm + 1–3 mục đích sử dụng (để thuật toán gợi ý có dữ liệu)
      interests: sample(TOPIC_IDS, randInt(2, 4)),
      purposes: sample(PURPOSES, randInt(1, 3)),
    });
  }

  const users = await insertInBatches<{ _id: Id; name: string; interests: string[] }>(UserModel, docs);
  log(`${users.length} tài khoản`);

  const result: BulkUsers = { ids: [], names: new Map(), interests: new Map() };
  for (const user of users) {
    result.ids.push(user._id);
    result.names.set(String(user._id), user.name);
    result.interests.set(String(user._id), user.interests);
  }
  return result;
}

/**
 * Tạo các cặp người ngẫu nhiên: mỗi người chọn `min`–`max` người khác.
 * Bỏ cặp tự nối với chính mình và cặp trùng. `symmetric = true` nghĩa là (A, B) và (B, A) tính là một cặp (như bạn bè).
 */
function randomPairs(ids: Id[], min: number, max: number, symmetric: boolean): [Id, Id][] {
  const seenKeys = new Set<string>();
  const pairs: [Id, Id][] = [];
  for (const a of ids) {
    for (const b of sample(ids, randInt(min, max))) {
      if (String(a) === String(b)) continue;
      let key = `${a}|${b}`;
      if (symmetric) key = [String(a), String(b)].sort().join('|');
      if (seenKeys.has(key)) continue;
      seenKeys.add(key);
      pairs.push([a, b]);
    }
  }
  return pairs;
}

/** Bạn bè (mỗi người 4–9 bạn) và theo dõi (mỗi người theo dõi 4–12 người). */
export async function createRelations(userIds: Id[]) {
  const friendships = randomPairs(userIds, 4, 9, true);
  await insertInBatches(
    FriendshipModel,
    friendships.map(([userA, userB]) => ({ userA, userB }))
  );

  const follows = randomPairs(userIds, 4, 12, false);
  await insertInBatches(
    FollowModel,
    follows.map(([follower, following]) => ({ follower, following }))
  );

  log(`${friendships.length} quan hệ bạn bè, ${follows.length} lượt theo dõi`);
}
