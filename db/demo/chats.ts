// Bước 6 của dữ liệu demo: hội thoại 1-1, nhóm chat và tin nhắn.
import { ConversationModel } from '../../server/models/Conversation';
import { MessageModel } from '../../server/models/Message';
import { MINUTE, SeedUser, ago } from './helpers';
import { People } from './users';

/** Hội thoại 1-1: hai người nói lần lượt (A, B, A, B...). */
type ChatSeed = { userA: SeedUser; userB: SeedUser; messages: string[] };

/** Tạo một hội thoại 1-1; tin cuối cùng để người nhận CHƯA đọc (để có số tin chưa đọc). */
async function createPrivateChat(chat: ChatSeed, minutesBack: number) {
  const { userA, userB, messages } = chat;
  const conversation = await ConversationModel.create({ isGroup: false, participants: [userA._id, userB._id] });

  for (let i = 0; i < messages.length; i++) {
    const sender = i % 2 === 0 ? userA : userB;
    const isLastMessage = i === messages.length - 1;
    await MessageModel.create({
      conversation: conversation._id,
      sender: sender._id,
      kind: 'text',
      content: messages[i],
      readBy: isLastMessage ? [sender._id] : [userA._id, userB._id],
      createdAt: ago((minutesBack + (messages.length - i) * 3) * MINUTE),
    });
  }

  // Thời điểm hoạt động cuối của hội thoại (dùng để xếp danh sách chat); timestamps: false để mongoose không tự ghi đè
  await ConversationModel.updateOne(
    { _id: conversation._id },
    { $set: { updatedAt: ago(minutesBack * MINUTE) } },
    { timestamps: false }
  );
}

/** Tạo nhóm chat "Nhóm đồ án tốt nghiệp" kèm vài tin nhắn. */
async function createGroupChat(people: People) {
  const { hoang, bao, duy, phuc } = people;
  const group = await ConversationModel.create({
    isGroup: true,
    name: 'Nhóm đồ án tốt nghiệp',
    avatar: 'https://api.dicebear.com/7.x/shapes/svg?seed=group1',
    participants: [hoang._id, bao._id, duy._id, phuc._id],
  });

  // sender = null nghĩa là tin hệ thống (ví dụ "... đã tạo nhóm")
  const groupMessages: { sender: SeedUser | null; content: string }[] = [
    { sender: null, content: 'Trần Xuân Hoàng đã tạo nhóm "Nhóm đồ án tốt nghiệp".' },
    { sender: hoang, content: 'Mọi người nhớ nộp báo cáo trước thứ 6 nhé' },
    { sender: bao, content: 'Ok, phần của mình xong 80% rồi' },
    { sender: phuc, content: 'Mình review phần backend cho nhé' },
    { sender: duy, content: 'Em làm slide xong tối nay ạ 👍' },
  ];

  for (let i = 0; i < groupMessages.length; i++) {
    const { sender, content } = groupMessages[i];
    const minutesBack = (groupMessages.length - i) * 20;
    if (sender) {
      await MessageModel.create({
        conversation: group._id,
        sender: sender._id,
        kind: 'text',
        content,
        readBy: [sender._id],
        createdAt: ago(minutesBack * MINUTE),
      });
    } else {
      await MessageModel.create({
        conversation: group._id,
        kind: 'system',
        content,
        readBy: [],
        createdAt: ago(minutesBack * MINUTE),
      });
    }
  }
}

/** Tạo 5 hội thoại 1-1 và 1 nhóm chat; trả về tổng số hội thoại đã tạo. */
export async function createConversations(people: People) {
  const { hoang, bao, cam, duy, ha, linh, phuc } = people;
  const privateChats: ChatSeed[] = [
    {
      userA: hoang,
      userB: bao,
      messages: ['Ê Bảo, mai họp nhóm lúc mấy giờ?', '9h sáng nhé, ở thư viện', 'Ok, nhớ mang laptop', 'Chuẩn bị slide chưa đấy 😂'],
    },
    {
      userA: hoang,
      userB: duy,
      messages: ['Phần realtime chạy ổn chưa em?', 'Ổn rồi anh, tin nhắn hiện ngay luôn', 'Tuyệt, tối anh review code nhé'],
    },
    {
      userA: bao,
      userB: cam,
      messages: ['Chào Cẩm, dạo này khoẻ không?', 'Mình khoẻ, cảm ơn Bảo nhé!', 'Cuối tuần đi cà phê không?', 'Ok luôn, mấy giờ vậy?'],
    },
    {
      userA: duy,
      userB: phuc,
      messages: ['Anh ơi cho em hỏi về deploy với ạ', 'Ừ em cứ hỏi', 'Sao build bị lỗi esbuild anh nhỉ?', 'Để anh xem log giúp em'],
    },
    {
      userA: ha,
      userB: linh,
      messages: ['Quán bún chả hôm trước ở đâu vậy?', 'Để mình gửi địa chỉ cho', 'Cảm ơn Linh nhiều nha 🥰'],
    },
  ];

  // Hội thoại đầu tiên mới nhất (10 phút trước), mỗi hội thoại sau cũ hơn 45 phút
  let minutesBack = 10;
  for (const chat of privateChats) {
    await createPrivateChat(chat, minutesBack);
    minutesBack += 45;
  }

  await createGroupChat(people);
  return privateChats.length + 1;
}
