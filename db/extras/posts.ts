// Bước 1 của dữ liệu bổ sung: làm mới bài viết đã có trong database.
//   - Bài có nội dung TRÙNG với bài khác (vd hàng trăm bài cùng một câu) → viết lại nội dung bằng bộ ghép câu (seedPhrases.ts).
//   - Bài có ảnh đã bị loại khỏi kho (ảnh lạc đề) → chọn lại ảnh khớp nội dung.
// Bài viết lại vẫn giữ đúng loại (bài trang, bài nhóm, reel, check-in...) và đúng chủ đề cũ, nên bình luận cũ vẫn hợp.
import { PostModel } from '../../server/models/Post';
import { PageModel } from '../../server/models/Page';
import { GroupModel } from '../../server/models/Group';
import { UserModel } from '../../server/models/User';
import { extractHashtags } from '../../server/utils/hashtags';
import { topicLabel, topicsFor } from '../../server/utils/topics';
import { pick } from '../seedRandom';
import { basePollQuestion, imagesFor, reelCaption, topicText, wallMessage } from '../seedContent';
import { checkinText, pageAnnouncement, pollQuestion, quoteText, shortStatus } from '../seedPhrases';
import { ALL_IMAGE_URLS, CITY_IMAGE_TAG, PAGE_IMAGE_TAG, TOPIC_DATA, TOPICS } from '../seedTopics';
import { videoTopic } from '../seedVideos';
import { log, splitIntoChunks } from '../bulk/helpers';

/** Những trường của bài cần đọc để viết lại. */
interface StoredPost {
  _id: unknown;
  content?: string;
  images?: string[];
  video?: string;
  kind?: string;
  page?: unknown;
  group?: unknown;
  location?: string;
  wallOwner?: unknown;
  poll?: unknown;
}

/** Nội dung mới + từ khoá ảnh khớp nội dung đó. */
interface Rewritten {
  content: string;
  imageTag: string;
}

/** Tên trang, chủ đề nhóm, tên người: tra theo id. */
interface Lookups {
  pageNames: Map<string, string>;
  groupTopics: Map<string, string>;
  userNames: Map<string, string>;
}

const SHARE_MARK = '[Chia sẻ từ @';

/** Chủ đề (nhãn chữ thường như trong TOPIC_DATA, vd "du lịch") đoán từ nội dung bài; không đoán được thì undefined. */
function topicOfText(text: string) {
  const ids = topicsFor(text);
  for (const id of ids) {
    const label = topicLabel(id).toLowerCase();
    if (TOPIC_DATA[label]) return label;
  }
  return undefined;
}

/** Bài có phải bài check-in không (có địa điểm và nội dung nhắc đúng địa điểm đó). */
function isCheckin(post: StoredPost) {
  return !!post.location && !!post.content?.includes(post.location);
}

/** Từ khoá ảnh khớp nội dung hiện tại của bài (dùng khi chỉ cần thay ảnh, không đổi chữ). */
function imageTagFor(post: StoredPost, lookups: Lookups) {
  const content = post.content ?? '';
  if (post.page) {
    const name = lookups.pageNames.get(String(post.page)) ?? '';
    return PAGE_IMAGE_TAG[name] ?? 'shop';
  }
  if (isCheckin(post)) return CITY_IMAGE_TAG[post.location ?? ''] ?? 'landscape';
  const topic = topicOfText(content);
  if (!topic) return 'landscape';
  // Bài dựng từ một câu có sẵn của chủ đề → dùng đúng từ khoá ảnh của câu đó
  const { lines, lineTags, imageTags } = TOPIC_DATA[topic];
  const lineIndex = lines.findIndex((line) => content.includes(line));
  if (lineIndex >= 0) return lineTags[lineIndex];
  return pick(imageTags);
}

/** Viết lại nội dung của một bài trùng, giữ đúng loại bài và chủ đề cũ. */
function rewrite(post: StoredPost, lookups: Lookups): Rewritten {
  const content = post.content ?? '';

  if (post.poll) {
    // Bài thăm dò: giữ câu hỏi gốc (khớp các lựa chọn), chỉ thêm câu dẫn / câu nói thêm cho khác nhau
    return { content: pollQuestion(basePollQuestion(content)), imageTag: 'landscape' };
  }
  if (post.page) {
    const name = lookups.pageNames.get(String(post.page)) ?? '';
    return { content: pageAnnouncement(name), imageTag: PAGE_IMAGE_TAG[name] ?? 'shop' };
  }
  if (post.wallOwner) {
    return { content: wallMessage(lookups.userNames.get(String(post.wallOwner))), imageTag: 'landscape' };
  }
  if (isCheckin(post)) {
    const city = post.location ?? '';
    return { content: checkinText(city), imageTag: CITY_IMAGE_TAG[city] ?? 'landscape' };
  }

  // Chủ đề: theo video (nếu có), theo nhóm (nếu là bài nhóm), cuối cùng theo nội dung cũ
  let topic: string | undefined;
  if (post.video) topic = videoTopic(post.video);
  if (!topic && post.group) topic = lookups.groupTopics.get(String(post.group));
  if (!topic) topic = topicOfText(content);

  if (post.kind === 'reel') {
    const reelTopic = topic ?? pick(TOPICS);
    return { content: reelCaption(reelTopic), imageTag: 'landscape' };
  }
  if (!topic) {
    // Trạng thái ngắn / trích dẫn: không thuộc chủ đề nào
    if (content.startsWith('"')) return { content: quoteText(), imageTag: 'landscape' };
    return { content: shortStatus(), imageTag: 'landscape' };
  }

  const fresh = topicText(topic);
  const shareAt = content.indexOf(SHARE_MARK);
  if (shareAt >= 0) {
    // Bài chia sẻ: giữ nguyên lời dẫn và tên người được chia sẻ, chỉ thay phần nội dung được chia sẻ
    const headerEnd = content.indexOf(':\n', shareAt);
    if (headerEnd >= 0) return { content: `${content.slice(0, headerEnd + 2)}${fresh.text}`, imageTag: fresh.imageTag };
  }
  return { content: fresh.text, imageTag: fresh.imageTag };
}

/** Ảnh có bị loại khỏi kho không (chỉ xét ảnh Wikimedia của dữ liệu mẫu; ảnh người dùng tự tải lên giữ nguyên). */
function isRetiredImage(url: string) {
  return url.includes('wikimedia.org') && !ALL_IMAGE_URLS.has(url);
}

/** Đọc sẵn tên trang, chủ đề nhóm và tên người để tra nhanh. */
async function loadLookups(): Promise<Lookups> {
  const [pages, groups, users] = await Promise.all([
    PageModel.find().select('name').lean(),
    GroupModel.find().select('topics').lean(),
    UserModel.find().select('name').lean(),
  ]);
  const pageNames = new Map(pages.map((page) => [String(page._id), page.name]));
  const groupTopics = new Map<string, string>();
  for (const group of groups) {
    const topicId = group.topics?.[0];
    if (topicId) groupTopics.set(String(group._id), topicLabel(topicId).toLowerCase());
  }
  const userNames = new Map(users.map((user) => [String(user._id), user.name]));
  return { pageNames, groupTopics, userNames };
}

/** Viết lại bài trùng nội dung và thay ảnh lạc đề. Chạy lại nhiều lần cũng được: lần sau chỉ còn ít bài phải sửa. */
export async function refreshPosts() {
  const lookups = await loadLookups();
  const posts: StoredPost[] = await PostModel.find()
    .sort({ createdAt: 1 })
    .select('content images video kind page group location wallOwner poll')
    .lean();

  const seenContents = new Set<string>();
  const updates = [];
  let rewrittenCount = 0;
  let reimagedCount = 0;

  for (const post of posts) {
    const content = post.content ?? '';
    const isDuplicate = content.length > 0 && seenContents.has(content);
    seenContents.add(content);
    const images = post.images ?? [];
    const hasRetiredImage = images.some(isRetiredImage);
    if (!isDuplicate && !hasRetiredImage) continue;

    const set: Record<string, unknown> = {};
    let imageTag: string;
    if (isDuplicate) {
      // Câu vừa ghép mà trùng câu đã có thì ghép lại (tối đa 5 lần)
      let next = rewrite(post, lookups);
      for (let attempt = 0; attempt < 5 && seenContents.has(next.content); attempt++) next = rewrite(post, lookups);
      set.content = next.content;
      // Hashtag và chủ đề tính lại theo nội dung mới (server cũng tự tính như vậy khi đăng bài thật)
      set.hashtags = extractHashtags(next.content);
      set.topics = topicsFor(next.content);
      imageTag = next.imageTag;
      seenContents.add(next.content);
      rewrittenCount++;
    } else {
      imageTag = imageTagFor(post, lookups);
      reimagedCount++;
    }
    if (images.length > 0) {
      // Giữ số ảnh như cũ; ảnh đầu đúng từ khoá của câu, các ảnh sau cùng chủ đề
      const topic = topicOfText(String(set.content ?? content));
      const others = topic ? TOPIC_DATA[topic].imageTags : [];
      set.images = imagesFor(imageTag, others, images.length);
    }
    updates.push({ updateOne: { filter: { _id: post._id }, update: { $set: set } } });
  }

  for (const chunk of splitIntoChunks(updates, 1000)) {
    await PostModel.bulkWrite(chunk, { timestamps: false }); // không đổi updatedAt: bài cũ vẫn là bài cũ
  }
  log(`Viết lại ${rewrittenCount} bài trùng nội dung, thay ảnh cho ${reimagedCount} bài có ảnh lạc đề`);
}
