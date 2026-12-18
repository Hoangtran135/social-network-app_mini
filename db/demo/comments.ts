// Bước 4 của dữ liệu demo: bình luận (kèm trả lời của tác giả bài và lượt thích).
import { CommentModel } from '../../server/models/Comment';
import { PostModel } from '../../server/models/Post';
import { DAY, MINUTE, SeedUser, pick, rand, randInt, shuffle } from './helpers';
import { CreatedPost } from './posts';

const COMMENT_TEXTS = [
  'Hay quá!',
  'Đẹp quá bạn ơi 😍',
  'Chúc mừng nhé!',
  'Cho mình xin info với',
  'Haha đúng rồi đó',
  'Xuất sắc!',
  'Nhìn thích ghê',
  'Hôm nào rủ mình với nha',
  'Tuyệt vời 👏',
  'Kỷ niệm đẹp quá',
];
const REPLY_TEXTS = ['Cảm ơn bạn nhiều nha 🥰', 'Ok để mình gửi nhé', 'Hẹn lần sau đi cùng!', 'Haha chuẩn luôn'];

/** Thêm bình luận cho khoảng 65% số bài; trả về tổng số bình luận đã tạo. */
export async function createComments(createdPosts: CreatedPost[], users: SeedUser[]) {
  let commentCount = 0;

  for (const { post, author, createdAt } of createdPosts) {
    // Khoảng 35% số bài không có bình luận nào
    if (rand() < 0.35) continue;

    const otherUsers = users.filter((user) => String(user._id) !== String(author._id));
    const commenters = shuffle(otherUsers).slice(0, randInt(1, 3));

    // Bình luận luôn sau thời điểm đăng bài, trong vòng 2 ngày và không vượt quá hiện tại
    const timeSincePost = Math.max(Date.now() - createdAt.getTime(), MINUTE);
    const maxDelay = Math.min(timeSincePost, 2 * DAY);
    let commentsOnPost = 0;

    for (const commenter of commenters) {
      const commentedAt = new Date(createdAt.getTime() + Math.floor(rand() * maxDelay));
      const comment = await CommentModel.create({
        post: post._id,
        author: commenter._id,
        content: pick(COMMENT_TEXTS),
        likes: shuffle(users).slice(0, randInt(0, 3)).map((user) => user._id),
        createdAt: commentedAt,
      });
      commentsOnPost++;

      // Thỉnh thoảng (40%) tác giả bài trả lời lại bình luận
      if (rand() < 0.4) {
        const replyText = pick(REPLY_TEXTS);
        const repliedAt = Math.min(commentedAt.getTime() + randInt(5, 120) * MINUTE, Date.now());
        await CommentModel.create({
          post: post._id,
          author: author._id,
          content: replyText,
          parent: comment._id,
          createdAt: new Date(repliedAt),
        });
        commentsOnPost++;
      }
    }

    await PostModel.updateOne({ _id: post._id }, { $set: { commentsCount: commentsOnPost } });
    commentCount += commentsOnPost;
  }

  return commentCount;
}
