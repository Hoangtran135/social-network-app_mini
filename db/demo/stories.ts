// Bước 5 của dữ liệu demo: story (tin 24 giờ), tạo trong vài giờ gần đây nên vẫn còn hạn.
import { StoryModel } from '../../server/models/Story';
import { DAY, HOUR, SeedUser, ago, photoUrl, pick, randInt, shuffle } from './helpers';
import { People } from './users';

const GRADIENTS = [
  'from-indigo-500 via-purple-500 to-pink-500',
  'from-amber-500 via-rose-500 to-purple-600',
  'from-emerald-400 via-teal-500 to-cyan-600',
  'from-blue-600 via-indigo-600 to-violet-800',
];

/** Một story mẫu: ai đăng, loại ảnh hay chữ, nội dung (đường dẫn ảnh hoặc câu chữ), đăng cách đây mấy giờ. */
type StorySeed = { user: SeedUser; type: 'image' | 'text'; value: string; hoursBack: number };

/** Tạo 6 story; trả về số story đã tạo. */
export async function createStories(people: People, users: SeedUser[]) {
  const { cam, bao, linh, khoa, nam, maianh } = people;
  const storySeeds: StorySeed[] = [
    { user: cam, type: 'image', value: photoUrl('story-cam', 600, 1000), hoursBack: 2 },
    { user: bao, type: 'text', value: 'Cuối tuần rồi, đi đâu chơi đây mọi người? 🏖️', hoursBack: 4 },
    { user: linh, type: 'image', value: photoUrl('story-linh', 600, 1000), hoursBack: 6 },
    { user: khoa, type: 'text', value: 'Live lúc 20h tối nay nha 🎮', hoursBack: 9 },
    { user: nam, type: 'image', value: photoUrl('story-nam', 600, 1000), hoursBack: 13 },
    { user: maianh, type: 'text', value: 'Hôm nay trời đẹp quá 🌤️', hoursBack: 18 },
  ];

  const stories = storySeeds.map((story) => {
    const createdAt = ago(story.hoursBack * HOUR);
    const isImage = story.type === 'image';
    const backgroundGradient = pick(GRADIENTS);
    // Vài người đã xem story, mỗi người xem vào một lúc sau khi story được đăng
    const viewers = shuffle(users)
      .slice(0, randInt(1, 5))
      .map((viewer) => ({ user: viewer._id, viewedAt: ago(randInt(0, story.hoursBack) * HOUR) }));

    return {
      user: story.user._id,
      type: story.type,
      privacy: 'public',
      mediaUrl: isImage ? story.value : undefined,
      textContent: isImage ? undefined : story.value,
      backgroundGradient,
      createdAt,
      expiresAt: new Date(createdAt.getTime() + DAY), // hết hạn sau 24 giờ
      viewers,
    };
  });
  await StoryModel.insertMany(stories);

  return stories.length;
}
