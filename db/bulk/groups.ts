// Bước 3 của dữ liệu lớn: nhóm và thành viên nhóm.
import { GroupModel } from '../../server/models/Group';
import { GroupMemberModel, ROLE_RANK } from '../../server/models/GroupMember';
import { topicsFor, topicIdByLabel } from '../../server/utils/topics';
import { chance, pick, randInt, sample } from '../seedRandom';
import { CITIES, GROUP_NAMES } from '../seedContent';
import { GROUP_TOPIC } from '../seedTopics';
import { GROUPS, Id, insertInBatches, log } from './helpers';

/** Một nhóm đã tạo; `topicName` là tên gốc trong GROUP_NAMES (để biết chủ đề), `members[0]` luôn là chủ nhóm. */
export type SeededGroup = { id: Id; topicName: string; members: Id[] };

type GroupRole = keyof typeof ROLE_RANK;

/** Chủ đề của nhóm: dùng chủ đề gán sẵn trong GROUP_TOPIC nếu có, nếu không thì đoán theo tên nhóm. */
function groupTopics(name: string) {
  const label = GROUP_TOPIC[name];
  if (!label) return topicsFor(name);
  return [topicIdByLabel(label)];
}

/** Vai trò theo vị trí trong danh sách thành viên: người đầu là chủ nhóm, hai người kế là quản trị viên, còn lại là thành viên. */
function roleAt(position: number): GroupRole {
  if (position === 0) return 'owner';
  if (position <= 2) return 'admin';
  return 'member';
}

/**
 * Tên gốc và tên hiển thị của nhóm thứ `index`: 30 nhóm đầu dùng đúng GROUP_NAMES,
 * các nhóm sau ghép thêm tên thành phố cho khác nhau (vd "Hội yêu du lịch Đà Nẵng", rồi "... Đà Nẵng 2" nếu hết thành phố).
 */
function groupNameAt(index: number) {
  const topicName = GROUP_NAMES[index % GROUP_NAMES.length];
  const round = Math.floor(index / GROUP_NAMES.length); // vòng 0 = tên gốc
  if (round === 0) return { topicName, name: topicName };
  const city = CITIES[(round - 1) % CITIES.length];
  const cityRound = Math.floor((round - 1) / CITIES.length); // đã dùng hết thành phố thì thêm số
  const suffix = cityRound === 0 ? '' : ` ${cityRound + 1}`;
  return { topicName, name: `${topicName} ${city}${suffix}` };
}

/** Tạo GROUPS nhóm (mặc định 30); mỗi nhóm có chủ nhóm + 25–120 thành viên khác. */
export async function createGroups(userIds: Id[]): Promise<SeededGroup[]> {
  const names = Array.from({ length: GROUPS }, (_, i) => groupNameAt(i));
  const groupDocs = names.map(({ topicName, name }) => {
    const isPrivate = chance(0.3);
    return {
      name,
      description: `Nơi giao lưu về "${name.toLowerCase()}". Ai quan tâm đều được chào đón.`,
      rules: ['Tôn trọng mọi người', 'Không quảng cáo', 'Đăng đúng chủ đề'],
      privacy: isPrivate ? 'private' : 'public',
      joinQuestions: isPrivate ? ['Vì sao bạn muốn tham gia nhóm?'] : [],
      postApproval: chance(0.25),
      topics: groupTopics(topicName),
      owner: pick(userIds),
    };
  });
  const groups = await insertInBatches<{ _id: Id; owner: Id }>(GroupModel, groupDocs);

  // Chọn thành viên cho từng nhóm
  const seededGroups: SeededGroup[] = [];
  const memberDocs = [];
  for (let i = 0; i < groups.length; i++) {
    const group = groups[i];
    const notOwner = userIds.filter((userId) => String(userId) !== String(group.owner));
    const roster = [group.owner, ...sample(notOwner, randInt(25, 120))];
    seededGroups.push({ id: group._id, topicName: names[i].topicName, members: roster });

    for (let position = 0; position < roster.length; position++) {
      const role = roleAt(position);
      memberDocs.push({ group: group._id, user: roster[position], role, rank: ROLE_RANK[role], status: 'active' });
    }
  }
  await insertInBatches(GroupMemberModel, memberDocs);

  // Lưu sẵn số thành viên trong mỗi nhóm (để không phải đếm lại mỗi lần hiển thị)
  const updates = seededGroups.map((group) => ({
    updateOne: { filter: { _id: group.id }, update: { $set: { membersCount: group.members.length } } },
  }));
  await GroupModel.bulkWrite(updates);

  log(`${groups.length} nhóm, ${memberDocs.length} lượt tham gia`);
  return seededGroups;
}
