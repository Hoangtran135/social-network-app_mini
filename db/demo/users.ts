// Bước 1 của dữ liệu demo: tạo 12 người dùng (đầy đủ họ + tên đệm + tên).
import bcrypt from 'bcryptjs';
import { UserModel } from '../../server/models/User';
import { DAY, HOUR, SeedUser, ago, avatarUrl, photoUrl, rand, randInt } from './helpers';

/** Mật khẩu chung của mọi tài khoản demo. */
export const DEMO_PASSWORD = '123456';

/** Thông tin 12 tài khoản demo. Người đầu tiên (xuanhoang@demo.vn) là tài khoản dùng khi bảo vệ. */
const DEMO_USERS = [
  {
    name: 'Trần Xuân Hoàng',
    username: 'xuanhoang',
    email: 'xuanhoang@demo.vn',
    bio: 'Sinh viên bảo vệ đồ án tốt nghiệp 🎓',
    workplace: 'Social Network App',
    education: 'Đại học Bách Khoa Hà Nội',
    location: 'Hà Nội',
  },
  {
    name: 'Nguyễn Quốc Bảo',
    username: 'quocbao',
    email: 'user1@demo.vn',
    bio: 'Yêu công nghệ & du lịch 🌍',
    workplace: 'FPT Software',
    education: 'Đại học FPT',
    location: 'Đà Nẵng',
  },
  {
    name: 'Lê Thị Minh Cẩm',
    username: 'camle',
    email: 'user2@demo.vn',
    bio: 'Đam mê nhiếp ảnh 📸',
    workplace: 'Studio Cẩm',
    education: 'Đại học Kiến trúc TP.HCM',
    location: 'TP. Hồ Chí Minh',
  },
  {
    name: 'Phạm Đức Duy',
    username: 'ducduy',
    email: 'user3@demo.vn',
    bio: 'Sinh viên CNTT năm 4, thích React',
    workplace: 'Thực tập sinh tại VNG',
    education: 'Đại học Bách Khoa Hà Nội',
    location: 'Hà Nội',
  },
  {
    name: 'Hoàng Thu Hà',
    username: 'thuha',
    email: 'user4@demo.vn',
    bio: 'Thích đọc sách và cà phê ☕',
    workplace: 'NXB Trẻ',
    education: 'Đại học Sư phạm TP.HCM',
    location: 'TP. Hồ Chí Minh',
  },
  {
    name: 'Vũ Anh Khoa',
    username: 'anhkhoa',
    email: 'user5@demo.vn',
    bio: 'Streamer / Gamer 🎮',
    workplace: 'Freelancer',
    education: 'Đại học Cần Thơ',
    location: 'Cần Thơ',
  },
  {
    name: 'Đặng Ngọc Linh',
    username: 'ngoclinh',
    email: 'user6@demo.vn',
    bio: 'Yêu ẩm thực, review đồ ăn 🍜',
    workplace: 'FoodTour VN',
    education: 'Đại học Kinh tế Đà Nẵng',
    location: 'Đà Nẵng',
  },
  {
    name: 'Bùi Gia Phúc',
    username: 'giaphuc',
    email: 'user7@demo.vn',
    bio: 'Kỹ sư phần mềm, mê chạy bộ 🏃',
    workplace: 'Viettel',
    education: 'Học viện Bưu chính Viễn thông',
    location: 'Hà Nội',
  },
  {
    name: 'Ngô Thanh Tùng',
    username: 'thanhtung',
    email: 'user8@demo.vn',
    bio: 'Guitar & cà phê sáng 🎸',
    workplace: 'Giáo viên âm nhạc',
    education: 'Nhạc viện TP.HCM',
    location: 'TP. Hồ Chí Minh',
  },
  {
    name: 'Trịnh Mai Anh',
    username: 'maianh',
    email: 'user9@demo.vn',
    bio: 'Designer, thích màu pastel 🎨',
    workplace: 'Tiki',
    education: 'Đại học Mỹ thuật Công nghiệp',
    location: 'Hà Nội',
  },
  {
    name: 'Đỗ Hải Nam',
    username: 'hainam',
    email: 'user10@demo.vn',
    bio: 'Phượt thủ, đã đi 50 tỉnh thành 🏍️',
    workplace: 'Hướng dẫn viên du lịch',
    education: 'Đại học Văn hoá Hà Nội',
    location: 'Hải Phòng',
  },
  {
    name: 'Phan Bảo Ngọc',
    username: 'baongoc',
    email: 'user11@demo.vn',
    bio: 'Bác sĩ nội trú, mê làm bánh 🍰',
    workplace: 'Bệnh viện Bạch Mai',
    education: 'Đại học Y Hà Nội',
    location: 'Hà Nội',
  },
];

/** Lưu 12 người dùng demo vào database, trả về danh sách theo đúng thứ tự của DEMO_USERS. */
export async function createUsers(): Promise<SeedUser[]> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  const newUsers = DEMO_USERS.map((info) => ({
    ...info,
    passwordHash,
    avatar: avatarUrl(info.username),
    coverImage: photoUrl(`cover-${info.username}`, 1200, 400),
    isOnline: rand() > 0.5,
    lastActive: ago(randInt(1, 48) * HOUR),
    // Tham gia từ 4–5 năm trước, để các bài kỷ niệm (1–4 năm trước) nằm sau ngày tham gia
    joinDate: ago((4 * 365 + randInt(10, 300)) * DAY),
  }));
  return UserModel.insertMany(newUsers);
}

/**
 * Đặt tên ngắn cho từng người (theo đúng thứ tự trong DEMO_USERS),
 * để các bước sau viết `people.hoang`, `people.bao`... thay vì `users[0]`, `users[1]`... cho dễ đọc.
 */
export function namePeople(users: SeedUser[]) {
  const [hoang, bao, cam, duy, ha, khoa, linh, phuc, tung, maianh, nam, ngoc] = users;
  return { hoang, bao, cam, duy, ha, khoa, linh, phuc, tung, maianh, nam, ngoc };
}

/** Kiểu của đối tượng `people` ở trên: { hoang: SeedUser, bao: SeedUser, ... }. */
export type People = ReturnType<typeof namePeople>;
