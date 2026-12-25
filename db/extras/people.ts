// Danh sách người dùng mà các bước dữ liệu bổ sung cần: tài khoản bulk (@seed.local), tài khoản demo (@demo.vn) và bạn bè của họ.
import { UserModel } from '../../server/models/User';
import { FriendshipModel } from '../../server/models/Friendship';
import { Id } from '../bulk/helpers';

export interface People {
  /** Tài khoản do seedBulk tạo (bulkNNNN@seed.local). */
  bulk: Id[];
  /** Tài khoản demo (xuanhoang@demo.vn, user1@demo.vn...). */
  demo: Id[];
  /** Tài khoản chính để thử: xuanhoang@demo.vn. */
  main: Id;
  /** Tên hiển thị theo id. */
  names: Map<string, string>;
  /** Bạn bè của từng tài khoản demo (theo id). */
  friendsOf: Map<string, Id[]>;
}

export async function loadPeople(): Promise<People> {
  const [bulkUsers, demoUsers] = await Promise.all([
    UserModel.find({ email: /@seed\.local$/ }).select('name').lean(),
    UserModel.find({ email: /@demo\.vn$/ }).select('name email').lean(),
  ]);
  const mainUser = demoUsers.find((user) => user.email === 'xuanhoang@demo.vn');
  if (!mainUser || bulkUsers.length === 0) {
    throw new Error('Cần chạy seedDemo.ts và seedBulk.ts trước (chưa có xuanhoang@demo.vn hoặc tài khoản bulk).');
  }

  const names = new Map<string, string>();
  for (const user of [...bulkUsers, ...demoUsers]) names.set(String(user._id), user.name);

  // Bạn bè của từng tài khoản demo: một Friendship lưu một cặp (userA, userB)
  const friendsOf = new Map<string, Id[]>();
  for (const user of demoUsers) {
    const pairs = await FriendshipModel.find({ $or: [{ userA: user._id }, { userB: user._id }] }).lean();
    const friends = pairs.map((pair) => (String(pair.userA) === String(user._id) ? pair.userB : pair.userA));
    friendsOf.set(String(user._id), friends);
  }

  return {
    bulk: bulkUsers.map((user) => user._id),
    demo: demoUsers.map((user) => user._id),
    main: mainUser._id,
    names,
    friendsOf,
  };
}
