// Bước 4 của dữ liệu bổ sung: tin nhắn cho các chức năng chat mới.
//   - Chat chung của nhóm (mọi thành viên trong một cuộc trò chuyện).
//   - Hộp thư của trang: khách nhắn hỏi, đội quản lý trang trả lời.
//   - Chat giữa tài khoản chính và bạn bè: có trả lời tin nhắn, ghim, tin nhắn thoại, ảnh, cảm xúc, đã sửa, đã thu hồi.
import { Types } from 'mongoose';
import { topicLabel } from '../../server/utils/topics';
import { ConversationModel } from '../../server/models/Conversation';
import { MessageModel } from '../../server/models/Message';
import { GroupModel } from '../../server/models/Group';
import { GroupMemberModel } from '../../server/models/GroupMember';
import { PageModel } from '../../server/models/Page';
import { PageFollowModel } from '../../server/models/PageFollow';
import { chance, pick, rand, randInt, sample } from '../seedRandom';
import { CHAT_LINES, PAGE_CHAT, VOICE_CLIPS } from '../seedPhrases';
import { GENERAL_COMMENTS, TOPIC_DATA, TOPICS, imageUrl } from '../seedTopics';
import { Id, insertInBatches, log } from '../bulk/helpers';
import { People } from './people';

const MINUTE = 60_000;
const EMOJIS = ['❤️', '😆', '👍', '😮', '😢'];

/** Một tin nhắn sắp tạo (có sẵn _id để tin sau trả lời được tin trước). */
type MessageDoc = Record<string, unknown> & { _id: Types.ObjectId; createdAt: Date };

/** Một cuộc trò chuyện vừa dựng: tài liệu cuộc trò chuyện + các tin nhắn của nó. */
interface Thread {
  conversation: Record<string, unknown> & { _id: Types.ObjectId };
  messages: MessageDoc[];
}

/**
 * Người đã xem tin: tin cũ thì mọi người (trừ người gửi) đã xem; 3 tin cuối chỉ vài người xem
 * → mỗi cuộc trò chuyện có tối đa vài tin "chưa đọc" như thật, không phải hàng chục.
 */
function readers(participants: Id[], sender: Id, isRecent: boolean) {
  const others = participants.filter((id) => String(id) !== String(sender));
  if (!isRecent) return others;
  return sample(others, randInt(0, 4));
}

/** Cảm xúc của 1–2 người trên một tin nhắn: { userId: emoji }. */
function someReactions(participants: Id[]) {
  const reactions: Record<string, string> = {};
  for (const userId of sample(participants, randInt(1, 2))) reactions[String(userId)] = pick(EMOJIS);
  return reactions;
}

/** Cách dựng một chuỗi tin nhắn. */
interface ThreadPlan {
  conversationId: Types.ObjectId;
  participants: Id[];
  count: number;
  /** Tin đầu tiên gửi cách đây bao nhiêu phút (các tin sau cách nhau 1–90 phút). */
  startMinutesAgo: number;
  /** Người gửi và nội dung của tin thứ i. */
  nextText: (i: number) => [Id, string];
  /** Chủ đề để chọn ảnh gửi kèm; không có thì không gửi ảnh / tin thoại (vd hộp thư của trang). */
  topic?: string;
}

/** Dựng các tin nhắn liên tiếp theo `plan`; một số tin có ảnh, tin thoại, trả lời tin trước, cảm xúc, đã sửa hoặc đã thu hồi. */
function buildMessages(plan: ThreadPlan) {
  const { conversationId, participants, count, startMinutesAgo, nextText, topic } = plan;
  const messages: MessageDoc[] = [];
  let at = Date.now() - startMinutesAgo * MINUTE;
  for (let i = 0; i < count; i++) {
    at += randInt(1, 90) * MINUTE;
    if (at > Date.now()) at = Date.now() - (count - i) * MINUTE;
    const [sender, text] = nextText(i);
    const message: MessageDoc = {
      _id: new Types.ObjectId(),
      conversation: conversationId,
      sender,
      content: text,
      readBy: readers(participants, sender, i >= count - 3),
      createdAt: new Date(at),
    };
    const roll = rand();
    if (topic && roll < 0.08) {
      message.content = '';
      message.attachments = [{ type: 'audio', url: pick(VOICE_CLIPS), name: 'Tin nhắn thoại.wav', size: `${randInt(60, 170)} KB` }];
    } else if (topic && roll < 0.16) {
      message.attachments = [{ type: 'image', url: imageUrl(pick(TOPIC_DATA[topic].imageTags), randInt(0, 50)), name: 'anh.jpg' }];
    }
    if (i > 2 && chance(0.15)) message.replyTo = pick(messages.slice(-4))._id;
    if (chance(0.15)) message.reactions = someReactions(participants);
    if (chance(0.03)) message.editedAt = new Date(at + 2 * MINUTE);
    if (i > 0 && chance(0.02)) {
      message.isRecalled = true;
      message.content = '';
      message.attachments = [];
    }
    messages.push(message);
  }
  return messages;
}

/** Tin nhắn đầu tiên có chữ (để ghim). */
function firstTextMessage(messages: MessageDoc[]) {
  return messages.find((message) => String(message.content).length > 0 && !message.isRecalled);
}

/** Chat chung cho các nhóm xuanhoang tham gia và thêm một số nhóm đông thành viên khác (tổng tối đa 60 nhóm). */
async function groupChats(people: People): Promise<Thread[]> {
  if (await ConversationModel.exists({ group: { $exists: true } })) return []; // đã tạo ở lần chạy trước
  const existing = new Set((await ConversationModel.find({ group: { $exists: true } }).select('group').lean()).map((c: { group: Id }) => String(c.group)));
  const mainGroups = (await GroupMemberModel.find({ user: people.main, status: 'active' }).select('group').lean()).map((m: { group: Id }) => String(m.group));
  const bigGroups = (await GroupModel.find({ membersCount: { $gte: 30 } }).select('_id').lean()).map((g: { _id: Id }) => String(g._id));
  const chosen = [...new Set([...sample(mainGroups, 25), ...sample(bigGroups, 35)])].filter((id) => !existing.has(id));

  const threads: Thread[] = [];
  for (const groupId of chosen) {
    const group = await GroupModel.findById(groupId).select('name avatar owner topics').lean();
    const members = (await GroupMemberModel.find({ group: groupId, status: 'active' }).select('user').lean()).map((m: { user: Id }) => m.user);
    if (!group || members.length < 3) continue;
    let topic = topicLabel(group.topics?.[0] ?? '').toLowerCase();
    if (!TOPIC_DATA[topic]) topic = pick(TOPICS);
    const conversationId = new Types.ObjectId();
    const talkers = sample(members, Math.min(members.length, 8)); // một số người hay nói chuyện trong nhóm
    const lines = [...CHAT_LINES, ...TOPIC_DATA[topic].comments, ...GENERAL_COMMENTS];
    const messages = buildMessages({
      conversationId,
      participants: members,
      count: randInt(8, 25),
      startMinutesAgo: randInt(600, 6000),
      nextText: () => [pick(talkers), pick(lines)],
      topic,
    });
    const pinned = chance(0.5) ? firstTextMessage(messages) : undefined;
    threads.push({
      conversation: { _id: conversationId, isGroup: true, group: group._id, name: group.name, avatar: group.avatar, participants: members, createdBy: group.owner, pinnedMessage: pinned?._id },
      messages,
    });
  }
  return threads;
}

/** Hộp thư của trang: mỗi trang 2–5 khách (người theo dõi); xuanhoang nhắn cho 2 trang. */
async function pageChats(people: People): Promise<Thread[]> {
  if (await ConversationModel.exists({ page: { $exists: true } })) return []; // đã tạo ở lần chạy trước
  const pages = await PageModel.find().select('name avatar owner admins editors moderators').lean();
  const mainPages = new Set(sample(pages, 2).map((page) => String(page._id)));
  const threads: Thread[] = [];
  for (const page of pages) {
    const team: Id[] = [page.owner, ...(page.admins ?? []), ...(page.editors ?? []), ...(page.moderators ?? [])];
    const teamIds = new Set(team.map(String));
    const followers = (await PageFollowModel.find({ page: page._id }).select('user').lean()).map((f: { user: Id }) => f.user);
    const customers = sample(followers.filter((id: Id) => !teamIds.has(String(id))), randInt(2, 5));
    if (mainPages.has(String(page._id)) && !teamIds.has(String(people.main))) customers.push(people.main);

    for (const customer of customers) {
      if (await ConversationModel.exists({ page: page._id, customer })) continue;
      const conversationId = new Types.ObjectId();
      const participants = [customer, ...new Set(team.map(String))].map((id) => new Types.ObjectId(String(id)));
      // Khách hỏi → trang trả lời → khách cảm ơn (lặp lại 1–2 lượt)
      const script: [Id, string][] = [];
      const rounds = randInt(1, 2);
      for (let r = 0; r < rounds; r++) {
        const index = randInt(0, PAGE_CHAT.questions.length - 1);
        script.push([customer, PAGE_CHAT.questions[index]], [pick(team), PAGE_CHAT.answers[index]]);
      }
      script.push([customer, pick(PAGE_CHAT.thanks)]);
      const messages = buildMessages({ conversationId, participants, count: script.length, startMinutesAgo: randInt(300, 4000), nextText: (i) => script[i] });
      threads.push({
        conversation: { _id: conversationId, isGroup: true, page: page._id, customer, name: page.name, avatar: page.avatar, participants },
        messages,
      });
    }
  }
  return threads;
}

/** Chat 1-1 giữa xuanhoang và bạn bè chưa từng nhắn với nhau, cộng một nhóm chat bạn thân. */
async function friendChats(people: People): Promise<Thread[]> {
  if (await ConversationModel.exists({ name: 'Hội bạn thân 🎉' })) return []; // đã tạo ở lần chạy trước
  const friends = people.friendsOf.get(String(people.main)) ?? [];
  const threads: Thread[] = [];
  for (const friend of sample(friends, 12)) {
    const exists = await ConversationModel.exists({ isGroup: false, participants: { $all: [people.main, friend], $size: 2 } });
    if (exists) continue; // hai người đã có cuộc trò chuyện từ dữ liệu demo
    const conversationId = new Types.ObjectId();
    const pair = [people.main, friend];
    let lineIndex = randInt(0, CHAT_LINES.length - 1);
    const messages = buildMessages({
      conversationId,
      participants: pair,
      count: randInt(6, 30),
      startMinutesAgo: randInt(200, 20000),
      nextText: (i) => {
        lineIndex = (lineIndex + 1) % CHAT_LINES.length; // nối tiếp các câu chat để hội thoại tự nhiên
        return [pair[i % 2], CHAT_LINES[lineIndex]];
      },
      topic: pick(TOPICS),
    });
    const pinned = chance(0.3) ? firstTextMessage(messages) : undefined;
    threads.push({ conversation: { _id: conversationId, isGroup: false, participants: pair, pinnedMessage: pinned?._id }, messages });
  }

  if (friends.length >= 4) {
    const conversationId = new Types.ObjectId();
    const members = [people.main, ...sample(friends, 4)];
    const messages = buildMessages({ conversationId, participants: members, count: 30, startMinutesAgo: 3000, nextText: () => [pick(members), pick(CHAT_LINES)], topic: 'du lịch' });
    threads.push({
      conversation: { _id: conversationId, isGroup: true, name: 'Hội bạn thân 🎉', participants: members, createdBy: people.main, themeColor: '#7c3aed', pinnedMessage: firstTextMessage(messages)?._id },
      messages,
    });
  }
  return threads;
}

/** Ghi các cuộc trò chuyện và tin nhắn; updatedAt của cuộc trò chuyện = lúc có tin nhắn cuối (để xếp đúng thứ tự). */
async function saveThreads(label: string, threads: Thread[]) {
  if (threads.length === 0) return log(`${label}: không có gì mới`);
  await insertInBatches(ConversationModel, threads.map((thread) => thread.conversation));
  const messages = threads.flatMap((thread) => thread.messages);
  await insertInBatches(MessageModel, messages);
  for (const thread of threads) {
    const last = thread.messages[thread.messages.length - 1];
    await ConversationModel.collection.updateOne({ _id: thread.conversation._id }, { $set: { updatedAt: last.createdAt } });
  }
  log(`${label}: ${threads.length} cuộc trò chuyện, ${messages.length} tin nhắn`);
}

/** Tài khoản chính chỉ còn tin chưa đọc ở UNREAD_CONVERSATIONS cuộc trò chuyện mới nhất (như thật, không phải hàng trăm tin). */
const UNREAD_CONVERSATIONS = 6;

async function limitUnreadForMain(people: People) {
  const conversations = await ConversationModel.find({ participants: people.main }).sort({ updatedAt: -1 }).select('_id').lean();
  const older = conversations.slice(UNREAD_CONVERSATIONS).map((conversation: { _id: Id }) => conversation._id);
  await MessageModel.updateMany({ conversation: { $in: older } }, { $addToSet: { readBy: people.main } });
}

export async function seedChats(people: People) {
  await saveThreads('Chat nhóm', await groupChats(people));
  await saveThreads('Hộp thư trang', await pageChats(people));
  await saveThreads('Chat bạn bè', await friendChats(people));
  await limitUnreadForMain(people);
}
