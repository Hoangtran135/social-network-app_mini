import { Server as HttpServer } from 'http';
import { Server, Socket } from 'socket.io';
import mongoose from 'mongoose';
import { checkToken, BANNED_MESSAGE } from './jwtAuth';
import { UserModel } from './models/User';
import { ConversationModel } from './models/Conversation';
import { MessageModel } from './models/Message';

// REALTIME bằng Socket.io.
//
// Bình thường trình duyệt phải HỎI thì server mới trả lời (HTTP). Với Socket.io, trình duyệt giữ một kết nối luôn mở,
// nhờ đó server chủ động ĐẨY tin xuống được: tin nhắn mới, thông báo, bài viết mới... mà không cần tải lại trang.
//
// Mỗi người dùng có một "phòng" riêng tên "user:<id>". Gửi vào phòng đó thì mọi tab / thiết bị của họ đều nhận được.
//
// File này gồm 3 phần:
//   1. Các hàm emit...: gửi sự kiện tới một người / nhiều người / tất cả (các route gọi những hàm này)
//   2. Online / offline: mở kết nối đầu tiên → online; đóng tab CUỐI CÙNG → offline
//   3. Sự kiện từ trình duyệt gửi lên: "typing" (đang gõ) và "message:delivered" (tin nhắn đã tới máy)

let io: Server | null = null; // null khi chưa bật realtime (vd lúc chạy test API)

function roomOf(userId: string) {
  return `user:${userId}`;
}

// ---------- 1. Gửi sự kiện tới trình duyệt ----------

export function emitToUser(userId: string, event: string, payload: unknown) {
  io?.to(roomOf(userId)).emit(event, payload);
}

export function emitToUsers(userIds: string[], event: string, payload: unknown) {
  if (userIds.length === 0) return; // .to([]) của Socket.io nghĩa là "gửi cho tất cả" → phải dừng ở đây
  io?.to(userIds.map(roomOf)).emit(event, payload);
}

/** Gửi cho tất cả mọi người, trừ những người trong excludeUserIds. */
export function emitToEveryone(event: string, payload: unknown, excludeUserIds: string[] = []) {
  io?.except(excludeUserIds.map(roomOf)).emit(event, payload);
}

/** Ngắt mọi kết nối của một người (khi tài khoản bị khoá hoặc vừa đổi mật khẩu). */
export function disconnectUser(userId: string) {
  io?.in(roomOf(userId)).disconnectSockets(true);
}

// ---------- 2. Online / offline ----------

/** Số kết nối (tab) đang mở của từng người: chỉ khi về 0 mới coi là offline. */
const openConnections = new Map<string, number>();

/** Người này có đang mở trang ở tab / thiết bị nào không. */
export function isConnected(userId: string) {
  return openConnections.has(userId);
}

function isDatabaseReady() {
  return mongoose.connection.readyState === 1;
}

function isObjectId(value: unknown): value is string {
  return typeof value === 'string' && /^[0-9a-fA-F]{24}$/.test(value);
}

/** Ghi trạng thái online / offline vào database rồi báo cho mọi người. */
async function setPresence(userId: string, isOnline: boolean) {
  if (!isObjectId(userId) || !isDatabaseReady()) return;
  const lastActive = isOnline ? undefined : new Date();
  const update = isOnline ? { isOnline: true, $unset: { lastActive: 1 } } : { isOnline: false, lastActive };
  try {
    await UserModel.updateOne({ _id: userId }, update);
    io?.emit('presence:update', { userId, isOnline, lastActive: lastActive?.toISOString() });
  } catch {
    // Lỗi database không được làm sập kết nối realtime
  }
}

/**
 * Lúc server vừa khởi động thì chưa ai kết nối: đưa mọi người về offline.
 * Cần vì server tắt đột ngột (deploy, mất điện) không kịp ghi "offline" cho những người đang mở → họ sẽ hiện online mãi.
 */
export async function resetPresence() {
  await UserModel.updateMany({ isOnline: true }, { isOnline: false, lastActive: new Date() });
}

async function handleConnect(userId: string) {
  const count = (openConnections.get(userId) ?? 0) + 1;
  openConnections.set(userId, count);
  if (count === 1) await setPresence(userId, true);
}

async function handleDisconnect(userId: string) {
  const count = (openConnections.get(userId) ?? 1) - 1;
  if (count > 0) {
    openConnections.set(userId, count); // vẫn còn tab khác đang mở
    return;
  }
  openConnections.delete(userId);
  await setPresence(userId, false);
}

// ---------- 3. Sự kiện từ trình duyệt gửi lên ----------

/** Trình duyệt gửi gì lên cũng được (kể cả dữ liệu bậy) nên mọi trường đều để kiểu unknown và phải tự kiểm tra. */
interface ChatPayload {
  conversationId?: unknown;
  messageId?: unknown;
  isTyping?: unknown;
}

/** "Đang gõ...": chuyển tiếp cho các thành viên khác của cuộc trò chuyện. */
async function handleTyping(userId: string, payload: ChatPayload) {
  const { conversationId, isTyping } = payload;
  if (!isObjectId(conversationId)) return;
  const conversation = await ConversationModel.findOne({ _id: conversationId, participants: userId }).select('participants');
  if (!conversation) return; // không phải thành viên của cuộc trò chuyện này
  const others = conversation.participants.map(String).filter((id: string) => id !== userId);
  emitToUsers(others, 'typing', { conversationId, userId, isTyping: !!isTyping });
}

/** "Đã nhận": tin nhắn đã tới máy người nhận → ghi lại và báo cho người gửi. */
async function handleDelivered(userId: string, payload: ChatPayload) {
  const { conversationId, messageId } = payload;
  if (!isObjectId(conversationId) || !isObjectId(messageId)) return;
  const isMember = await ConversationModel.exists({ _id: conversationId, participants: userId });
  if (!isMember) return;
  const message = await MessageModel.findOneAndUpdate(
    { _id: messageId, conversation: conversationId, sender: { $ne: userId } },
    { $addToSet: { deliveredTo: userId } }
  );
  if (message) emitToUser(String(message.sender), 'message:delivered', { conversationId, messageId, userId });
}

/**
 * Tạo một HÀNG ĐỢI: các việc được làm lần lượt, việc trước xong mới tới việc sau.
 * Nếu làm song song thì "bắt đầu gõ" và "ngừng gõ" có thể tới máy người kia theo thứ tự ngược → chữ "đang gõ..." bị kẹt lại.
 * Việc nào lỗi (dữ liệu sai, database trục trặc) thì bỏ qua, không làm sập server.
 */
function createQueue() {
  let previous: Promise<void> = Promise.resolve();
  return (job: () => Promise<void>) => {
    previous = previous.then(async () => {
      try {
        if (isDatabaseReady()) await job();
      } catch {
        // bỏ qua việc bị lỗi
      }
    });
  };
}

function handleSocket(socket: Socket) {
  const userId: string = socket.data.userId;
  const addToQueue = createQueue();
  socket.join(roomOf(userId));
  handleConnect(userId);
  socket.on('typing', (payload: ChatPayload) => addToQueue(() => handleTyping(userId, payload)));
  socket.on('message:delivered', (payload: ChatPayload) => addToQueue(() => handleDelivered(userId, payload)));
  socket.on('disconnect', () => handleDisconnect(userId));
}

/** Gắn Socket.io vào HTTP server. Trình duyệt phải gửi token khi kết nối: io(url, { auth: { token } }). */
export function setupSocketServer(httpServer: HttpServer) {
  io = new Server(httpServer, { cors: { origin: true, credentials: true } });

  // Kiểm tra token một lần lúc kết nối, sai thì không cho vào
  io.use(async (socket, next) => {
    const account = await checkToken(socket.handshake.auth?.token);
    if (!account) return next(new Error('Phiên đăng nhập không hợp lệ.'));
    if (account.banned) return next(new Error(BANNED_MESSAGE));
    socket.data.userId = account.userId;
    next();
  });

  io.on('connection', handleSocket);
}
