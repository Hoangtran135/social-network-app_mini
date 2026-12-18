// Bước 3 của dữ liệu demo: bài viết (bài thường, bài kỷ niệm, bài đăng lên tường người khác, bài gắn thẻ).
import mongoose from 'mongoose';
import { PostModel } from '../../server/models/Post';
import { DAY, HOUR, MINUTE, SeedUser, ago, photoUrl, pick, rand, randInt, sameDayYearsAgo, shuffle } from './helpers';
import { FriendPair, friendsOf } from './friends';
import { POSTS_BY_USER, PostSeed } from './posts-data';
import { People } from './users';

const REACTION_TYPES = ['like', 'love', 'haha', 'wow', 'sad'];

/** Thông tin của một bài đã tạo, để bước bình luận và thông báo dùng lại. */
export type CreatedPost = {
  post: { _id: mongoose.Types.ObjectId; wallOwner?: unknown; taggedUsers?: unknown[] };
  author: SeedUser;
  createdAt: Date;
};

// Khoảng thời gian cho bài thường thứ 1, 2, 3...: từ vài phút đến vài tháng trước
const RECENT_OFFSETS = [
  () => randInt(5, 50) * MINUTE,
  () => randInt(2, 20) * HOUR,
  () => randInt(1, 6) * DAY + randInt(0, 23) * HOUR,
  () => randInt(8, 30) * DAY + randInt(0, 23) * HOUR,
  () => randInt(40, 200) * DAY + randInt(0, 23) * HOUR,
];

/** Tạo toàn bộ bài viết demo; trả về danh sách bài đã tạo. */
export async function createPosts(users: SeedUser[], people: People, friendPairs: FriendPair[]): Promise<CreatedPost[]> {
  const createdPosts: CreatedPost[] = [];
  const usedMinutes = new Set<number>();

  /** Đảm bảo không có 2 bài đăng trùng đúng một phút (nếu trùng thì lùi thêm 7 phút). */
  function uniqueTime(date: Date) {
    let time = date.getTime();
    while (usedMinutes.has(Math.floor(time / MINUTE))) time -= 7 * MINUTE;
    usedMinutes.add(Math.floor(time / MINUTE));
    return new Date(time);
  }

  /** Chọn người thả cảm xúc: bạn bè của tác giả + 3 người bất kỳ, bỏ người trùng và bỏ chính tác giả. */
  function pickReactors(author: SeedUser) {
    const candidates = shuffle([...friendsOf(author, friendPairs), ...shuffle(users).slice(0, 3)]);
    const seenIds = new Set<string>([String(author._id)]);
    const pool: SeedUser[] = [];
    for (const user of candidates) {
      const id = String(user._id);
      if (seenIds.has(id)) continue;
      seenIds.add(id);
      pool.push(user);
    }
    return pool.slice(0, randInt(0, Math.min(8, pool.length)));
  }

  /** Lưu một bài viết (kèm cảm xúc ngẫu nhiên) và ghi nhớ nó vào `createdPosts`. */
  async function createPost(author: SeedUser, seedPost: PostSeed, createdAt: Date, extra: Record<string, unknown> = {}) {
    const reactors = pickReactors(author);
    const imageCount = seedPost.images || 0;
    const images = Array.from({ length: imageCount }, (_, i) => photoUrl(`${author.username}-${createdAt.getTime()}-${i}`));

    const post = await PostModel.create({
      author: author._id,
      content: seedPost.content,
      images,
      privacy: seedPost.privacy || 'public',
      feeling: seedPost.feeling,
      location: seedPost.location,
      reactions: reactors.map((user) => ({ userId: user._id, type: pick(REACTION_TYPES) })),
      sharesCount: randInt(0, 3),
      createdAt,
      ...extra,
    });
    createdPosts.push({ post, author, createdAt });
  }

  for (const author of users) {
    const content = POSTS_BY_USER[author.username];

    // Bài thường: mỗi bài một khoảng thời gian khác nhau
    for (let i = 0; i < content.recent.length; i++) {
      const offset = RECENT_OFFSETS[i % RECENT_OFFSETS.length]() + randInt(0, 59) * MINUTE;
      await createPost(author, content.recent[i], uniqueTime(ago(offset)));
    }

    // Bài kỷ niệm: đúng ngày + tháng hôm nay, cách 1, 2, 3... năm (thỉnh thoảng lùi thêm 1 năm), vào các giờ khác nhau
    for (let i = 0; i < content.memories.length; i++) {
      let yearsBack = i + 1;
      if (rand() > 0.7) yearsBack += 1;
      const time = sameDayYearsAgo(yearsBack, randInt(7, 22), randInt(0, 59));
      await createPost(author, content.memories[i], uniqueTime(time));
    }
  }

  // Vài bài đăng lên tường người khác và có gắn thẻ bạn bè
  const { hoang, bao, cam, duy, ha, phuc, maianh } = people;
  await createPost(bao, { content: 'Chúc mừng sinh nhật Hoàng nhé! Sắp bảo vệ rồi, cố lên 🎂🎉' }, uniqueTime(ago(3 * HOUR)), {
    wallOwner: hoang._id,
  });
  await createPost(cam, { content: 'Tặng Hà bức ảnh chụp hôm đi Đà Lạt nè 📷', images: 1 }, uniqueTime(ago(2 * DAY)), {
    wallOwner: ha._id,
  });
  await createPost(duy, { content: 'Team đồ án họp nhóm lần cuối trước khi bảo vệ 💪', images: 1 }, uniqueTime(ago(9 * HOUR)), {
    taggedUsers: [hoang._id, phuc._id],
  });
  await createPost(
    hoang,
    { content: 'Đi ăn mừng hoàn thành demo cùng mọi người 🍻', images: 2, location: 'Hà Nội' },
    uniqueTime(ago(30 * HOUR)),
    { taggedUsers: [bao._id, duy._id, maianh._id] }
  );

  return createdPosts;
}

/** Tổng số bài "Kỷ niệm" trong dữ liệu mẫu (để in thống kê cuối script). */
export function countMemoryPosts() {
  let total = 0;
  for (const content of Object.values(POSTS_BY_USER)) total += content.memories.length;
  return total;
}
