import { PostModel } from '../models/Post';
import { PageModel } from '../models/Page';
import { ScheduledPostModel } from '../models/ScheduledPost';
import { postToJson, getId, Doc } from '../format';
import { emitToAllowedViewers } from '../rules/privacyRules';
import { extractHashtags } from '../utils/hashtags';
import { topicsFor } from '../utils/topics';
import { buildPoll } from '../utils/polls';
import { POPULATE } from '../routes/posts/helpers';
import { createNotification } from './createNotification';

// ĐĂNG BÀI VỚI TƯ CÁCH TRANG — dùng chung cho đăng ngay và bài hẹn giờ đến giờ.
// Bài của trang luôn công khai nên sự kiện realtime gửi theo quyền 'public'.

const CHECK_EVERY_MS = 60_000; // bao lâu kiểm tra bài hẹn giờ một lần

/** Tạo bài viết của trang, phát 'post:new' cho mọi người, trả về bài đã populate. */
export async function publishPagePost(pageId: unknown, authorId: string, fields: Doc) {
  const post = await PostModel.create({
    ...fields,
    author: authorId,
    page: pageId,
    privacy: 'public',
    hashtags: extractHashtags(fields.content),
    topics: topicsFor(fields.content, fields.topics),
    poll: buildPoll(fields.poll),
  });
  await post.populate(POPULATE);
  emitToAllowedViewers('public', authorId, 'post:new', { post: postToJson(post) });
  return post;
}

/**
 * Đăng một bài hẹn giờ ngay bây giờ (đến giờ, hoặc người quản lý bấm "Đăng ngay" — khi đó truyền thêm pageId
 * để chắc bài thuộc đúng trang). Không tìm thấy thì trả về null.
 * Xoá bản hẹn giờ TRƯỚC khi đăng: hai lần gọi cùng lúc thì chỉ lần xoá được mới đăng, không bị đăng 2 lần.
 */
export async function publishScheduledPost(scheduledId: unknown, pageId?: unknown) {
  const filter = pageId ? { _id: scheduledId, page: pageId } : { _id: scheduledId };
  const scheduled = await ScheduledPostModel.findOneAndDelete(filter);
  if (!scheduled) return null;
  const page = await PageModel.findById(scheduled.page);
  if (!page) return null; // trang đã bị xoá trong lúc chờ
  const post = await publishPagePost(page._id, getId(scheduled.author), scheduled.fields);
  await createNotification({
    user: getId(scheduled.author),
    actor: getId(scheduled.author),
    type: 'system',
    content: `Bài hẹn giờ của bạn trên trang "${page.name}" đã được đăng.`,
    targetType: 'post',
    targetId: post.id,
  });
  return post;
}

/** Đăng mọi bài hẹn giờ đã đến giờ. Trả về số bài vừa đăng. */
export async function publishDueScheduledPosts() {
  const due = await ScheduledPostModel.find({ publishAt: { $lte: new Date() } }).select('_id');
  const posts = await Promise.all(due.map((scheduled: Doc) => publishScheduledPost(scheduled._id)));
  return posts.filter(Boolean).length;
}

/** Bật vòng kiểm tra bài hẹn giờ mỗi phút (gọi một lần khi server khởi động). Lỗi một lượt thì ghi log, lượt sau thử lại. */
export function startScheduledPostTimer() {
  return setInterval(async () => {
    try {
      await publishDueScheduledPosts();
    } catch (err) {
      console.error('Lỗi khi đăng bài hẹn giờ:', err);
    }
  }, CHECK_EVERY_MS);
}
