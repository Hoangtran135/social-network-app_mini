// Bước 3 của dữ liệu bổ sung: dữ liệu cho các chức năng mới của Nhóm và Trang.
//   Nhóm: lời mời của bạn bè, thành viên bị cấm, yêu cầu tham gia chờ duyệt, bài chờ duyệt, sự kiện (đã diễn ra và sắp tới).
//   Trang: biên tập viên / kiểm duyệt viên, bài hẹn giờ đăng, sự kiện, lời mời theo dõi trang.
// Mỗi phần chỉ chạy khi chưa có dữ liệu loại đó, nên chạy lại script không tạo trùng.
import { GroupModel } from '../../server/models/Group';
import { GroupMemberModel, ROLE_RANK } from '../../server/models/GroupMember';
import { GroupEventModel } from '../../server/models/GroupEvent';
import { PageModel } from '../../server/models/Page';
import { PageFollowModel } from '../../server/models/PageFollow';
import { ScheduledPostModel } from '../../server/models/ScheduledPost';
import { NotificationModel } from '../../server/models/Notification';
import { PostModel } from '../../server/models/Post';
import { extractHashtags } from '../../server/utils/hashtags';
import { topicLabel, topicsFor } from '../../server/utils/topics';
import { DAY, chance, pick, randInt, sample } from '../seedRandom';
import { groupPostAbout } from '../seedContent';
import { EVENT_PLACES, EVENT_TITLES, pageAnnouncement } from '../seedPhrases';
import { PAGE_IMAGE_TAG, TOPIC_DATA, TOPICS, imageUrl } from '../seedTopics';
import { Id, insertInBatches, log } from '../bulk/helpers';
import { People } from './people';

const HOUR = 3_600_000;

/** Một nhóm cùng các thành viên đang hoạt động của nó. */
interface GroupInfo {
  _id: Id;
  name: string;
  owner: Id;
  privacy: string;
  postApproval: boolean;
  joinQuestions: string[];
  topic: string;
  members: Id[];
  admins: Id[];
}

/** Đọc mọi nhóm kèm thành viên đang hoạt động (và quản trị viên). */
async function loadGroups(): Promise<GroupInfo[]> {
  const groups = await GroupModel.find().select('name owner privacy postApproval joinQuestions topics').lean();
  const memberships = await GroupMemberModel.find({ status: 'active' }).select('group user role').lean();
  const membersOf = new Map<string, Id[]>();
  const adminsOf = new Map<string, Id[]>();
  for (const membership of memberships) {
    const key = String(membership.group);
    if (!membersOf.has(key)) membersOf.set(key, []);
    membersOf.get(key)?.push(membership.user);
    if (membership.role !== 'member') {
      if (!adminsOf.has(key)) adminsOf.set(key, []);
      adminsOf.get(key)?.push(membership.user);
    }
  }
  return groups.map((group) => {
    let topic = topicLabel(group.topics?.[0] ?? '').toLowerCase();
    if (!TOPIC_DATA[topic]) topic = pick(TOPICS);
    return {
      _id: group._id,
      name: group.name,
      owner: group.owner,
      privacy: group.privacy,
      postApproval: !!group.postApproval,
      joinQuestions: group.joinQuestions ?? [],
      topic,
      members: membersOf.get(String(group._id)) ?? [],
      admins: adminsOf.get(String(group._id)) ?? [group.owner],
    };
  });
}

/** Danh sách id dạng chuỗi (để so sánh nhanh bằng Set). */
function idSet(ids: Id[]) {
  return new Set(ids.map(String));
}

/** Thông báo kiểu "system" gắn với một nhóm / trang (bấm vào thì mở nhóm / trang đó). */
function systemNotice(user: Id, actor: Id, content: string, targetType: 'group' | 'page', targetId: Id, hoursBack: number) {
  return { user, actor, type: 'system', content, targetType, targetId: String(targetId), isRead: chance(0.4), createdAt: new Date(Date.now() - hoursBack * HOUR) };
}

/** Lời mời vào nhóm: mỗi tài khoản demo được 2–6 người bạn mời vào nhóm mà bạn đó đang tham gia. */
async function seedGroupInvites(people: People, groups: GroupInfo[]) {
  if (await GroupMemberModel.exists({ status: 'invited' })) return log('Đã có lời mời vào nhóm, bỏ qua');
  const invites = [];
  const notices = [];
  for (const userId of people.demo) {
    const friends = idSet(people.friendsOf.get(String(userId)) ?? []);
    // Nhóm mà người này CHƯA ở trong (kể cả chờ duyệt) và có ít nhất một người bạn đang là thành viên
    const mine = idSet((await GroupMemberModel.find({ user: userId }).select('group').lean()).map((m: { group: Id }) => m.group));
    const candidates = groups.filter((group) => !mine.has(String(group._id)) && group.members.some((m) => friends.has(String(m))));
    for (const group of sample(candidates, randInt(2, 6))) {
      const inviter = pick(group.members.filter((m) => friends.has(String(m))));
      invites.push({ group: group._id, user: userId, role: 'member', rank: ROLE_RANK.member, status: 'invited', invitedBy: inviter });
      notices.push(systemNotice(userId, inviter, `đã mời bạn tham gia nhóm "${group.name}".`, 'group', group._id, randInt(1, 240)));
    }
  }
  await insertInBatches(GroupMemberModel, invites);
  await insertInBatches(NotificationModel, notices);
  log(`${invites.length} lời mời vào nhóm`);
}

/** Thành viên bị cấm (khoảng 1/4 số nhóm, mỗi nhóm 1–3 người) và yêu cầu tham gia chờ duyệt ở nhóm riêng tư. */
async function seedBansAndRequests(people: People, groups: GroupInfo[]) {
  if (await GroupMemberModel.exists({ status: 'banned' })) return log('Đã có thành viên bị cấm, bỏ qua');
  const docs = [];
  for (const group of groups) {
    const inGroup = idSet(group.members);
    const outsiders = people.bulk.filter((id) => !inGroup.has(String(id)));
    const picked = sample(outsiders, 8);
    let next = 0;
    if (chance(0.25)) {
      for (const userId of picked.slice(0, randInt(1, 3))) {
        docs.push({ group: group._id, user: userId, role: 'member', rank: ROLE_RANK.member, status: 'banned' });
        next++;
      }
    }
    if (group.privacy === 'private' || chance(0.15)) {
      for (const userId of picked.slice(next, next + randInt(1, 4))) {
        const answers = group.joinQuestions.map((question) => ({ question, answer: pick(['Mình rất thích chủ đề này', 'Bạn bè giới thiệu', 'Muốn học hỏi thêm kinh nghiệm', 'Mình đã theo dõi nhóm từ lâu']) }));
        docs.push({ group: group._id, user: userId, role: 'member', rank: ROLE_RANK.member, status: 'pending', answers });
      }
    }
  }
  await insertInBatches(GroupMemberModel, docs);
  log(`${docs.length} thành viên bị cấm / yêu cầu chờ duyệt`);
}

/** Tài khoản chính làm quản trị viên ở vài nhóm (để thử duyệt thành viên, duyệt bài, cấm, thống kê). */
async function promoteMainUser(people: People, groups: GroupInfo[]) {
  const adminOf = groups.filter((group) => group.admins.some((id) => String(id) === String(people.main)));
  if (adminOf.length >= 5) return;
  const memberOf = groups.filter((group) => group.members.some((id) => String(id) === String(people.main)));
  const toPromote = sample(memberOf, 5 - adminOf.length);
  for (const group of toPromote) {
    await GroupMemberModel.updateOne({ group: group._id, user: people.main }, { $set: { role: 'admin', rank: ROLE_RANK.admin } });
    group.admins.push(people.main);
  }
  log(`xuanhoang làm quản trị viên thêm ${toPromote.length} nhóm`);
}

/** Bài chờ duyệt ở nhóm bật duyệt bài (và ở các nhóm xuanhoang quản trị). */
async function seedPendingPosts(people: People, groups: GroupInfo[]) {
  if (await PostModel.exists({ groupStatus: 'pending' })) return log('Đã có bài chờ duyệt, bỏ qua');
  const docs = [];
  for (const group of groups) {
    const mainIsAdmin = group.admins.some((id) => String(id) === String(people.main));
    if (!group.postApproval && !mainIsAdmin) continue;
    const count = randInt(1, 3);
    for (let n = 0; n < count; n++) {
      const { fields } = groupPostAbout(group.topic);
      const content = String(fields.content);
      docs.push({
        ...fields,
        author: pick(group.members),
        privacy: 'only_me',
        group: group._id,
        groupStatus: 'pending',
        topics: topicsFor(content),
        hashtags: extractHashtags(content),
        createdAt: new Date(Date.now() - randInt(1, 72) * HOUR),
      });
    }
  }
  await insertInBatches(PostModel, docs);
  log(`${docs.length} bài chờ duyệt trong nhóm`);
}

/** Một sự kiện: khoảng một nửa đã diễn ra (tối đa 60 ngày trước), còn lại sắp tới (tối đa 45 ngày tới). */
function eventTimes() {
  const offsetDays = randInt(-60, 45);
  const startsAt = new Date(Date.now() + offsetDays * DAY + randInt(8, 20) * HOUR);
  const endsAt = new Date(startsAt.getTime() + randInt(2, 5) * HOUR);
  return { startsAt, endsAt };
}

/** Người sẽ tham gia / quan tâm lấy từ một danh sách (không trùng nhau). */
function attendees(pool: Id[]) {
  const chosen = sample(pool, Math.min(pool.length, randInt(3, 40)));
  const goingCount = Math.floor(chosen.length * 0.6);
  return { going: chosen.slice(0, goingCount), interested: chosen.slice(goingCount) };
}

/** Sự kiện của nhóm (khoảng 60% số nhóm, 1–3 sự kiện) và của trang (mỗi trang 1–2 sự kiện). */
async function seedEvents(groups: GroupInfo[]) {
  if (await GroupEventModel.exists({})) return log('Đã có sự kiện, bỏ qua');
  const docs = [];
  for (const group of groups) {
    if (!chance(0.6)) continue;
    const count = randInt(1, 3);
    for (let n = 0; n < count; n++) {
      docs.push({
        group: group._id,
        creator: pick(group.admins),
        title: pick(EVENT_TITLES).replace('{x}', group.name),
        description: `Cùng gặp gỡ, giao lưu và chia sẻ kinh nghiệm về ${group.topic}. Mọi thành viên đều được chào đón!`,
        location: pick(EVENT_PLACES),
        ...eventTimes(),
        ...attendees(group.members),
      });
    }
  }

  const pages = await PageModel.find().select('name owner').lean();
  for (const page of pages) {
    const followers = (await PageFollowModel.find({ page: page._id }).select('user').lean()).map((f: { user: Id }) => f.user);
    const count = randInt(1, 2);
    for (let n = 0; n < count; n++) {
      docs.push({
        page: page._id,
        creator: page.owner,
        title: pick(['Ngày hội tri ân khách hàng', 'Khai trương chi nhánh mới', 'Livestream giới thiệu sản phẩm', 'Workshop miễn phí', 'Đêm nhạc gây quỹ']) + ` — ${page.name}`,
        description: `${page.name} mời bạn tham gia sự kiện với nhiều quà tặng hấp dẫn.`,
        location: pick(EVENT_PLACES),
        ...eventTimes(),
        ...attendees(followers),
      });
    }
  }
  await insertInBatches(GroupEventModel, docs);
  log(`${docs.length} sự kiện của nhóm và trang`);
}

/** Đội quản lý trang: mỗi trang thêm 1 biên tập viên và 1 kiểm duyệt viên (từ người theo dõi); xuanhoang làm biên tập viên / kiểm duyệt viên ở vài trang. */
async function seedPageRoles(people: People) {
  if (await PageModel.exists({ 'editors.0': { $exists: true } })) return log('Trang đã có biên tập viên, bỏ qua');
  const pages = await PageModel.find().select('owner admins').lean();
  const mainEditorOf = new Set(sample(pages, 2).map((page) => String(page._id)));
  const mainModeratorOf = new Set(sample(pages.filter((page) => !mainEditorOf.has(String(page._id))), 1).map((page) => String(page._id)));
  for (const page of pages) {
    const team = idSet([page.owner, ...(page.admins ?? [])]);
    const followers = (await PageFollowModel.find({ page: page._id }).select('user').lean()).map((f: { user: Id }) => f.user);
    const candidates = followers.filter((id: Id) => !team.has(String(id)) && String(id) !== String(people.main));
    const [editor, moderator] = sample(candidates, 2);
    const editors = [editor];
    const moderators = [moderator];
    if (mainEditorOf.has(String(page._id))) editors.push(people.main);
    if (mainModeratorOf.has(String(page._id))) moderators.push(people.main);
    await PageModel.updateOne({ _id: page._id }, { $set: { editors: editors.filter(Boolean), moderators: moderators.filter(Boolean) } });
  }
  log(`Thêm biên tập viên / kiểm duyệt viên cho ${pages.length} trang`);
}

/** Bài hẹn giờ: mỗi trang 1–3 bài sẽ tự đăng trong 1–20 ngày tới. */
async function seedScheduledPosts() {
  if (await ScheduledPostModel.exists({})) return log('Đã có bài hẹn giờ, bỏ qua');
  const pages = await PageModel.find().select('name owner').lean();
  const docs = [];
  let seq = 9000;
  for (const page of pages) {
    const count = randInt(1, 3);
    for (let n = 0; n < count; n++) {
      const fields: Record<string, unknown> = { content: pageAnnouncement(page.name), privacy: 'public' };
      seq += 1;
      if (chance(0.6)) fields.images = [imageUrl(PAGE_IMAGE_TAG[page.name] ?? 'shop', seq)];
      docs.push({ page: page._id, author: page.owner, fields, publishAt: new Date(Date.now() + randInt(1, 20) * DAY + randInt(0, 23) * HOUR) });
    }
  }
  await insertInBatches(ScheduledPostModel, docs);
  log(`${docs.length} bài hẹn giờ đăng của trang`);
}

/** Lời mời theo dõi trang: mỗi tài khoản demo nhận 2–4 lời mời từ bạn bè, cho trang mình chưa theo dõi. */
async function seedPageInvites(people: People) {
  if (await NotificationModel.exists({ targetType: 'page', content: /mời bạn theo dõi trang/ })) return log('Đã có lời mời theo dõi trang, bỏ qua');
  const pages = await PageModel.find().select('name').lean();
  const notices = [];
  for (const userId of people.demo) {
    const friends = people.friendsOf.get(String(userId)) ?? [];
    if (friends.length === 0) continue;
    const followed = idSet((await PageFollowModel.find({ user: userId }).select('page').lean()).map((f: { page: Id }) => f.page));
    const candidates = pages.filter((page) => !followed.has(String(page._id)));
    for (const page of sample(candidates, randInt(2, 4))) {
      notices.push(systemNotice(userId, pick(friends), `đã mời bạn theo dõi trang "${page.name}".`, 'page', page._id, randInt(1, 200)));
    }
  }
  await insertInBatches(NotificationModel, notices);
  log(`${notices.length} lời mời theo dõi trang`);
}

export async function seedCommunityFeatures(people: People) {
  const groups = await loadGroups();
  await seedGroupInvites(people, groups);
  await seedBansAndRequests(people, groups);
  await promoteMainUser(people, groups);
  await seedPendingPosts(people, groups);
  await seedEvents(groups);
  await seedPageRoles(people);
  await seedScheduledPosts();
  await seedPageInvites(people);
}
