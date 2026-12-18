// Bước 7 của dữ liệu lớn: story (tin 24 giờ) của từng người.
import { StoryModel } from '../../server/models/Story';
import { chance, hoursAgo, pick, randInt, sample } from '../seed-random';
import { STORY_EMOJIS, STORY_GRADIENTS, storyExpiry, storyText } from '../seed-content';
import { Id, insertInBatches, log } from './helpers';

const MINUTE = 60_000;

/** Một story của `user` (story thứ `index` của người đó): có người xem, cảm xúc nhanh, là ảnh hoặc chữ trên nền màu. */
function makeStory(user: Id, index: number, userIds: Id[]) {
  const createdAt = hoursAgo(8);

  // Người xem: 0–25 người, mỗi người xem trong vòng ~6,5 giờ sau khi đăng
  const viewers = sample(userIds, randInt(0, 25)).map((viewer) => ({
    user: viewer,
    viewedAt: new Date(createdAt.getTime() + randInt(1, 400) * MINUTE),
  }));
  // Tối đa 6 người xem thả cảm xúc nhanh
  const reactors = sample(viewers, randInt(0, Math.min(6, viewers.length)));
  const reactions = reactors.map((viewer) => ({ user: viewer.user, emoji: pick(STORY_EMOJIS) }));

  const isImage = chance(0.45);
  const privacy = chance(0.7) ? 'public' : 'friends';
  if (isImage) {
    return {
      user,
      type: 'image',
      privacy,
      mediaUrl: `https://picsum.photos/seed/story-${user}-${index}/600/1000`,
      createdAt,
      expiresAt: storyExpiry(createdAt),
      viewers,
      reactions,
    };
  }
  return {
    user,
    type: 'text',
    privacy,
    textContent: storyText(),
    backgroundGradient: pick(STORY_GRADIENTS),
    createdAt,
    expiresAt: storyExpiry(createdAt),
    viewers,
    reactions,
  };
}

/**
 * Story: 85% số người có 2–6 story trong vài giờ gần đây (còn hạn ≥ 16 giờ), gồm story chữ trên nền màu và story ảnh;
 * có người xem và cảm xúc nhanh. 70% công khai, 30% chỉ bạn bè.
 */
export async function createStories(userIds: Id[]) {
  const docs = [];
  for (const user of userIds) {
    if (chance(0.15)) continue; // một số người không đăng story
    const storyCount = randInt(2, 6);
    for (let i = 0; i < storyCount; i++) docs.push(makeStory(user, i, userIds));
  }
  await insertInBatches(StoryModel, docs);
  log(`${docs.length} story (hết hạn sau ≥ 16 giờ)`);
}
