import { chance, pick, rand, randInt, sample, weighted, daysAgo, DAY } from './seedRandom';
import { TOPIC_DATA, TOPICS, GROUP_TOPIC, PAGE_IMAGE_TAG, PAGE_COMMENTS, CITY_IMAGE_TAG, CHECKIN_COMMENTS, GENERAL_COMMENTS, WALL_COMMENTS, imageUrl } from './seedTopics';
import { TOPIC_EXTRAS, checkinText, composeTopicText, pageAnnouncement, pollQuestion, quoteText, shortStatus } from './seedPhrases';
import { nextVideo } from './seedVideos';

export { TOPICS };

// Kho nội dung tiếng Việt + các hàm dựng nội dung (bài viết, reel, story...) cho db/seedBulk.ts.

// ---------- Hồ sơ ----------
export const LAST = ['Nguyễn', 'Trần', 'Lê', 'Phạm', 'Hoàng', 'Huỳnh', 'Phan', 'Vũ', 'Võ', 'Đặng', 'Bùi', 'Đỗ', 'Hồ', 'Ngô', 'Dương', 'Lý'];
export const MIDDLE = ['Văn', 'Thị', 'Minh', 'Quốc', 'Ngọc', 'Gia', 'Thanh', 'Hữu', 'Đức', 'Anh', 'Thu', 'Bảo'];
export const FIRST = ['An', 'Bình', 'Châu', 'Dũng', 'Giang', 'Hà', 'Hải', 'Hiếu', 'Hoa', 'Hùng', 'Khánh', 'Lan', 'Linh', 'Long', 'Mai', 'Nam', 'Nga', 'Phong', 'Phúc', 'Quân', 'Sơn', 'Thảo', 'Tuấn', 'Trang', 'Trung', 'Vy', 'Yến', 'Hạnh', 'Lộc', 'Tâm'];
export const CITIES = ['Hà Nội', 'TP. Hồ Chí Minh', 'Đà Nẵng', 'Hải Phòng', 'Cần Thơ', 'Huế', 'Nha Trang', 'Đà Lạt', 'Vũng Tàu', 'Hội An', 'Sa Pa', 'Phú Quốc'];
export const WORKPLACES = ['FPT Software', 'VNG', 'Viettel', 'Shopee', 'Tiki', 'Freelancer', 'Sinh viên', 'Giáo viên', 'Bác sĩ', 'Kiến trúc sư'];

// ---------- Chủ đề ----------
function hashtagOf(topic: string) {
  return `#${topic.replace(/\s/g, '')}`;
}

export const GROUP_NAMES = ['Hội yêu du lịch', 'Dân công nghệ', 'Ẩm thực Việt', 'Nhiếp ảnh phố', 'Chạy bộ mỗi sáng', 'Đọc sách cùng nhau', 'Lập trình React', 'Mê phim hay', 'Thú cưng dễ thương', 'Game thủ Việt', 'Khởi nghiệp trẻ', 'Guitar & Piano', 'Học tiếng Anh', 'Phượt xe máy', 'Nấu ăn tại nhà', 'Cà phê cuối tuần', 'Cộng đồng AI', 'Yoga mỗi ngày', 'Đầu tư tài chính', 'Làm vườn trên sân thượng', 'Bóng đá phủi', 'Cờ vua online', 'Vẽ & thiết kế', 'Làm đẹp tự nhiên', 'Review sách hay', 'Du học sinh', 'Mẹ và bé', 'Xe cổ & mô tô', 'Âm nhạc indie', 'Marketing số'];
export const PAGE_NAMES = ['Tiệm bánh Hạnh Phúc', 'Cà phê Góc Phố', 'Tin công nghệ 24h', 'Nhà sách Trẻ', 'Phòng gym Fit+', 'Studio Ảnh Cưới', 'Quán phở Gia Truyền', 'Thời trang Minimal', 'Học viện Lập trình', 'Du lịch Việt Xanh', 'Cửa hàng Hoa Tươi', 'Podcast Chuyện Đêm', 'Nhạc viện Mini', 'Điện máy Số 1', 'Spa Thư Giãn', 'Nội thất Gỗ Ấm', 'Tiệm Sửa Xe Anh Ba', 'Kênh Review Phim', 'Trường Mầm Non Hoa Mai', 'Thú Y Pet Care'];

// ---------- Mẫu câu ----------
const WALL_MESSAGES = ['Chúc mừng sinh nhật {name} nhé! 🎂🎉', 'Lâu quá không gặp {name}, cuối tuần cà phê nhé?', 'Cảm ơn {name} đã giúp mình hôm trước ❤️', 'Chúc mừng {name} nhận việc mới! 🎊', 'Nhớ {name} quá, bao giờ về chơi?', '{name} ơi, tuổi mới thật nhiều niềm vui nha 🎈', 'Chúc {name} một tuần làm việc suôn sẻ!', 'Ảnh hôm trước chụp đẹp ghê, gửi {name} nè 📸', 'Hôm nào rảnh qua nhà mình chơi nha {name}!', 'Chúc mừng {name} tốt nghiệp! 🎓'];
const SHARE_MESSAGES = ['Hay quá nên chia sẻ lại!', 'Mọi người đọc thử nhé 👇', 'Đồng ý với quan điểm này.', 'Lưu lại để đọc sau.', 'Thông tin hữu ích cho ai cần.'];
const OLD_VERSIONS = ['Bản nháp đầu tiên của bài viết này.', 'Mới đăng, sẽ bổ sung sau.', 'Viết vội quá, sửa lại cho rõ ý.'];
const GROUP_QUESTIONS = ['Mọi người ơi, có ai biết chỗ nào tốt cho {t} không?', 'Mình mới tham gia nhóm, xin được chỉ giáo về {t} ạ!', 'Tuần này nhóm mình có buổi giao lưu về {t} không nhỉ?', 'Chia sẻ kinh nghiệm {t} của bạn trong 1 câu nào!'];
const FEELINGS = ['hạnh phúc 😊', 'hào hứng 🌟', 'thư giãn ☕', 'tuyệt vời 🌄', 'biết ơn 🙏', 'mệt mỏi 😴'];
export const REACTION_TYPES = ['like', 'love', 'haha', 'wow', 'sad', 'angry'] as const;

// ---------- Story ----------
export const STORY_GRADIENTS = ['from-indigo-500 via-purple-500 to-pink-500', 'from-amber-500 via-rose-500 to-purple-600', 'from-emerald-400 via-teal-500 to-cyan-600', 'from-blue-600 via-indigo-600 to-violet-800', 'from-rose-500 via-red-500 to-orange-500', 'from-slate-900 via-purple-900 to-slate-900'];
export const STORY_EMOJIS = ['❤️', '🔥', '👏', '😮', '😂'] as const;
const STORY_TEXTS = ['Hôm nay ăn gì đây? 🤔', 'Góc làm việc của mình ✨', 'Chill cuối ngày 🌇', 'Cảm ơn mọi người đã động viên ❤️', 'Bắt đầu một tuần mới!'];
/** Chữ trên story: câu ngắn có sẵn, trạng thái ngắn ghép hoặc một trích dẫn. */
export function storyText() {
  const roll = rand();
  if (roll < 0.3) return pick(STORY_TEXTS);
  if (roll < 0.8) return shortStatus();
  return quoteText();
}

// ---------- Dựng nội dung ----------
// Mỗi hàm trả về { ..., comments }: `comments` là kho bình luận PHÙ HỢP với đúng bài đó (bám nội dung, không nhắc "ảnh" khi bài không có ảnh).

/** Bình luận chỉ dùng khi bài có ảnh. */
const IMAGE_COMMENTS = ['Ảnh đẹp quá!', 'Góc chụp đẹp thật sự!', 'Ảnh này chụp ở đâu vậy bạn?'];
/** Bình luận cho reel. */
const REEL_COMMENTS = ['Video hay quá!', 'Quay đẹp ghê, bạn dựng bằng app nào vậy?', 'Nhạc nền nghe cuốn thật, tên bài gì vậy bạn?', 'Mình xem đi xem lại mấy lần rồi 😄'];

let imageSeq = 0; // đếm toàn cục: mỗi ảnh một khoá riêng nên không bị trùng ảnh

/** `count` ảnh: ảnh đầu theo từ khoá của chính câu chú thích (`first`), các ảnh sau thêm từ khoá khác cùng chủ đề. */
export function imagesFor(first: string, others: string[], count: number) {
  const order = [first, ...sample(others.filter((t) => t !== first), count - 1)];
  return order.slice(0, count).map((tag) => imageUrl(tag, ++imageSeq));
}

function imageCount() {
  return weighted([[1, 60], [2, 25], [3, 10], [4, 5]] as const);
}

/**
 * Một đoạn về chủ đề: câu chính (kèm từ khoá ảnh khớp với câu đó) ghép thêm câu mở đầu / kể thêm / kết (seedPhrases.ts)
 * + hashtag chủ đề (thường có) và vài hashtag chung. Số cách ghép rất lớn nên các bài hầu như không trùng nhau.
 */
export function topicText(topic: string) {
  const { lines, lineTags } = TOPIC_DATA[topic];
  const i = Math.floor(rand() * lines.length);
  const tags = chance(0.7) ? [hashtagOf(topic), ...sample(['#cuoctuan', '#chiase', '#vui', '#nhatky', '#camxuc'], randInt(0, 2))] : [];
  return { text: [composeTopicText(topic, lines[i]), ...tags].join(' '), imageTag: lineTags[i] };
}

/** Bài về chủ đề: nội dung `text`, có ảnh với xác suất p (ảnh đầu khớp câu chú thích), kèm kho bình luận (thêm bình luận về ảnh nếu có ảnh). */
function topicPost(topic: string, p: number, { text, imageTag }: { text: string; imageTag: string }, extra: Record<string, unknown> = {}) {
  const images = chance(p) ? imagesFor(imageTag, TOPIC_DATA[topic].imageTags, imageCount()) : undefined;
  return { fields: { content: text, ...extra, ...(images && { images }) }, comments: [...TOPIC_DATA[topic].comments, ...(images ? IMAGE_COMMENTS : [])] };
}

/** Một reel: chú thích riêng của reel + hashtag chủ đề, và một video (chưa dùng) đúng chủ đề đó. */
export function reelPost() {
  const topic = pick(TOPICS);
  return { content: reelCaption(topic), video: nextVideo(topic), comments: REEL_COMMENTS };
}

/** Chú thích ngắn của reel; {n} là một con số ngẫu nhiên. */
const REEL_CAPTIONS = [
  'Khoảnh khắc hôm nay 🎬', 'Chuyến đi cuối tuần ✈️', 'Làm cùng mình nhé!', 'POV: buổi sáng của mình ☕', 'Thử thách 30 ngày, ngày thứ {n}',
  'Góc nhỏ yêu thích của mình 🌿', 'Mẹo nhanh cho người mới bắt đầu', 'Tiếng nhạc này nghe là nghiện 🎶', 'Review nhanh sau {n} ngày dùng', 'Cùng đi dạo phố nào 🚶',
  '{n} giây thư giãn mỗi ngày', 'Một ngày của mình trong {n} giây', 'Thử làm theo trend xem sao 😆', 'Hậu trường buổi quay hôm nay', 'Mẹo số {n} mà ít ai biết',
];

/** Chú thích reel về một chủ đề: câu ngắn + (đôi khi) một câu kể thêm của chủ đề + hashtag. */
export function reelCaption(topic: string) {
  const caption = pick(REEL_CAPTIONS).replace('{n}', String(randInt(2, 60)));
  const extras = TOPIC_EXTRAS[topic] ?? [];
  const parts = [caption];
  if (extras.length > 0 && chance(0.5)) parts.push(pick(extras));
  parts.push(`${hashtagOf(topic)} #reel`);
  return parts.join(' ');
}

/** Câu hỏi kiểu cộng đồng về chủ đề: câu hỏi + (thường có) một câu kể hoàn cảnh của mình. */
function groupQuestion(topic: string) {
  const question = pick(GROUP_QUESTIONS).replace('{t}', topic);
  const extras = TOPIC_EXTRAS[topic] ?? [];
  if (extras.length === 0 || !chance(0.9)) return question;
  return `${question} ${pick(extras)}`;
}

/** Bài trong nhóm: đúng chủ đề của nhóm; ~30% là câu hỏi kiểu cộng đồng (không ảnh), còn lại 75% có ảnh. */
export function groupPost(groupName: string) {
  const topic = GROUP_TOPIC[groupName] ?? pick(TOPICS);
  return groupPostAbout(topic);
}

/** Bài trong một nhóm có chủ đề `topic` (vd "du lịch"). */
export function groupPostAbout(topic: string) {
  if (chance(0.3)) return { fields: { content: groupQuestion(topic) }, comments: TOPIC_DATA[topic].comments };
  return topicPost(topic, 0.75, topicText(topic));
}

/** Bài của trang: thông báo / khuyến mãi; 60% có ảnh đúng ngành của trang, bình luận kiểu khách hàng. */
export function pagePost(pageName: string) {
  const tag = PAGE_IMAGE_TAG[pageName] ?? 'shop';
  const images = chance(0.6) ? imagesFor(tag, [], 1) : undefined;
  return { fields: { content: pageAnnouncement(pageName), ...(images && { images }) }, comments: [...PAGE_COMMENTS, ...(images ? IMAGE_COMMENTS : [])] };
}

/** Ngữ cảnh để dựng một bài thường. */
interface PostContext {
  authorId: string;
  userIds: string[];
  names: Map<string, string>;
}

/** Các kiểu bài thường và trọng số — nội dung chủ đề (kèm ảnh) chiếm đa số, tổng cộng ~60% bài có ảnh. */
const POST_KINDS = [['standard', 50], ['short', 12], ['photos', 15], ['long', 6], ['checkin', 5], ['tagged', 5], ['video', 3], ['shared', 2], ['wall', 2]] as const;

type Built = { fields: Record<string, unknown> & { content: string }; comments: string[] };

/** Dựng nội dung + phần đính kèm của một bài thường, theo một kiểu ngẫu nhiên có trọng số. */
function normalPostBody({ authorId, userIds, names }: PostContext): Built {
  const others = userIds.filter((id) => id !== authorId);
  const topic = pick(TOPICS);
  switch (weighted(POST_KINDS)) {
    case 'short':
      return { fields: { content: chance(0.25) ? quoteText() : shortStatus() }, comments: GENERAL_COMMENTS };
    case 'long': {
      const main = topicText(topic);
      const more = sample(TOPIC_DATA[topic].lines, randInt(1, 2));
      return topicPost(topic, 0.5, { text: [main.text, ...more, hashtagOf(topic)].join('\n\n'), imageTag: main.imageTag });
    }
    case 'photos': {
      // Luôn có ảnh, ~85% kèm chú thích đúng chủ đề
      const caption = topicText(topic);
      const count = weighted([[1, 40], [2, 25], [3, 15], [4, 12], [5, 5], [6, 3]] as const);
      return { fields: { content: chance(0.85) ? caption.text : '', images: imagesFor(caption.imageTag, TOPIC_DATA[topic].imageTags, count) }, comments: [...TOPIC_DATA[topic].comments, ...IMAGE_COMMENTS] };
    }
    case 'video':
      return { fields: { content: topicText(topic).text, video: nextVideo(topic) }, comments: TOPIC_DATA[topic].comments };
    case 'checkin': {
      const city = pick(CITIES);
      const images = chance(0.8) ? imagesFor(CITY_IMAGE_TAG[city], [], 1) : undefined;
      return { fields: { content: checkinText(city), feeling: pick(FEELINGS), location: city, ...(images && { images }) }, comments: [...CHECKIN_COMMENTS, ...(images ? IMAGE_COMMENTS : [])] };
    }
    case 'tagged':
      return topicPost(topic, 0.7, topicText(topic), { taggedUsers: sample(others, randInt(1, 3)) });
    case 'shared': {
      const source = pick(others);
      return { fields: { content: `${pick(SHARE_MESSAGES)}\n\n[Chia sẻ từ @${names.get(source)}]:\n${topicText(topic).text}` }, comments: GENERAL_COMMENTS };
    }
    case 'wall': {
      const wallOwner = pick(others);
      return { fields: { content: wallMessage(names.get(wallOwner)), wallOwner }, comments: WALL_COMMENTS };
    }
    default:
      return topicPost(topic, 0.7, topicText(topic));
  }
}

/** Lời nhắn lên tường bạn bè, gọi tên người nhận (lấy tên cuối, vd "Nguyễn Văn An" → "An"). */
export function wallMessage(fullName = '') {
  const name = fullName.split(' ').pop() || 'bạn';
  return pick(WALL_MESSAGES).replace('{name}', name);
}

/** Quyền riêng tư theo tỉ lệ: 70% công khai, 25% bạn bè, 5% chỉ mình tôi. roll = số ngẫu nhiên từ 0 tới 1. */
function privacyFor(roll: number) {
  if (roll < 0.7) return 'public';
  if (roll < 0.95) return 'friends';
  return 'only_me';
}

/** Một bài thường hoàn chỉnh: nội dung theo kiểu ngẫu nhiên + quyền riêng tư, vị trí / cảm xúc rải rác, một số bài đã sửa / ghim / tắt bình luận. */
export function normalPost(ctx: PostContext) {
  const { fields: body, comments } = normalPostBody(ctx);
  const createdAt = daysAgo(365);
  const roll = rand();
  const post: Record<string, unknown> = {
    ...body,
    author: ctx.authorId,
    createdAt,
    privacy: body.wallOwner ? 'public' : privacyFor(roll),
    feeling: body.feeling ?? (chance(0.08) ? pick(FEELINGS) : undefined),
    location: body.location ?? (chance(0.08) ? pick(CITIES) : undefined),
    pinned: chance(0.007),
    commentsDisabled: chance(0.01),
  };
  if (chance(0.05)) {
    // Bài đã chỉnh sửa: có phiên bản cũ trong lịch sử
    const editedAt = new Date(createdAt.getTime() + randInt(1, 48) * 3_600_000);
    post.editedAt = editedAt;
    post.editHistory = [{ content: pick(OLD_VERSIONS), editedAt }];
  }
  return { post, comments };
}

/** Thời điểm hết hạn của một story: 24 giờ sau lúc tạo. */
export function storyExpiry(createdAt: Date) {
  return new Date(createdAt.getTime() + DAY);
}

// ---------- Thăm dò ý kiến mẫu ----------
const POLL_BANK = [
  { question: 'Cuối tuần này bạn thích đi du lịch ở đâu?', options: ['Biển', 'Núi', 'Phố cổ', 'Ở nhà nghỉ ngơi'] },
  { question: 'Bữa sáng yêu thích của bạn là gì?', options: ['Phở', 'Bánh mì', 'Xôi', 'Cà phê và bánh ngọt'] },
  { question: 'Bạn hay nghe nhạc vào lúc nào?', options: ['Khi làm việc', 'Khi đi đường', 'Trước khi ngủ', 'Cả ngày'] },
  { question: 'Môn thể thao bạn muốn thử tiếp theo?', options: ['Chạy bộ', 'Bơi lội', 'Yoga', 'Đạp xe'] },
  { question: 'Thể loại phim bạn thích nhất?', options: ['Hành động', 'Tâm lý', 'Hoạt hình', 'Kinh dị'] },
  { question: 'Bạn đọc sách giấy hay sách điện tử?', options: ['Sách giấy', 'Sách điện tử', 'Cả hai'] },
  { question: 'Bạn đang dùng hệ điều hành nào cho laptop?', options: ['Windows', 'macOS', 'Linux'] },
  { question: 'Thú cưng nào dễ thương nhất?', options: ['Chó', 'Mèo', 'Thỏ', 'Hamster'] },
  { question: 'Bạn chơi game trên nền tảng nào?', options: ['PC', 'Console', 'Điện thoại'] },
  { question: 'Điều gì quan trọng nhất khi khởi nghiệp?', options: ['Ý tưởng', 'Đội ngũ', 'Vốn', 'Thời điểm'] },
  { question: 'Loại cây bạn muốn trồng trên ban công?', options: ['Rau thơm', 'Hoa hồng', 'Sen đá', 'Cây ăn quả'] },
  { question: 'Bạn dùng kem chống nắng bao lâu một lần?', options: ['Mỗi ngày', 'Khi đi nắng', 'Hiếm khi'] },
];

/** Câu hỏi gốc trong POLL_BANK nằm trong nội dung bài thăm dò (bỏ câu dẫn / câu nói thêm); không thấy thì trả về nguyên nội dung. */
export function basePollQuestion(content: string) {
  const found = POLL_BANK.find((item) => content.includes(item.question));
  if (found) return found.question;
  return content;
}

/** Một bài thăm dò: câu hỏi làm nội dung, mỗi lựa chọn có số phiếu ngẫu nhiên từ các tài khoản cho trước. */
export function pollPostFields(voters: string[]) {
  const { question, options } = pick(POLL_BANK);
  const pool = sample(voters, randInt(3, Math.min(60, voters.length)));
  const buckets: string[][] = options.map(() => []);
  for (const voter of pool) buckets[randInt(0, options.length - 1)].push(voter);
  return {
    content: pollQuestion(question),
    poll: { options: options.map((text, i) => ({ text, votes: buckets[i] })), multiple: chance(0.15), endsAt: chance(0.3) ? new Date(Date.now() + randInt(1, 6) * DAY) : undefined },
  };
}

/** Thông tin liên hệ + nút kêu gọi hành động mẫu cho một trang (theo tên trang). */
export function pageContact(name: string, index: number) {
  const slug = name.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').toLowerCase().replace(/[^a-z0-9]+/g, '');
  const labels = ['shop', 'book', 'learn', 'contact', 'call', 'sign_up'] as const;
  return {
    phone: `09${String(10000000 + index * 7919).slice(0, 8)}`,
    email: `lienhe@${slug.slice(0, 12)}.vn`,
    hours: pick(['8:00 – 21:00 hằng ngày', '9:00 – 18:00 (Thứ Hai – Thứ Bảy)', '7:00 – 22:00 mỗi ngày', 'Mở cửa cả tuần, 24/7']),
    cta: chance(0.75) ? { label: pick(labels), url: `https://${slug.slice(0, 12)}.example.vn` } : undefined,
  };
}

/** Nhận xét mẫu của khách cho một trang, tương ứng số sao. */
export const REVIEW_TEXTS: Record<number, string[]> = {
  5: ['Rất tuyệt vời, nhân viên nhiệt tình!', 'Chất lượng vượt mong đợi, sẽ quay lại.', 'Mình rất hài lòng, xin cảm ơn trang.'],
  4: ['Khá tốt, còn một vài điểm nhỏ cần cải thiện.', 'Dịch vụ ổn, giá hợp lý.'],
  3: ['Tạm được, mong trang cải thiện thêm.', 'Bình thường, không có gì nổi bật.'],
  2: ['Chưa như kỳ vọng, phản hồi hơi chậm.'],
  1: ['Trải nghiệm không tốt, hy vọng trang xem xét lại.'],
};
