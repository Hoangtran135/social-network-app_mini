import mongoose from 'mongoose';

// CẬP NHẬT "NGUYÊN TỬ" (atomic): để nhiều người bấm cùng lúc mà dữ liệu vẫn đúng.
//
// Vấn đề: nếu làm kiểu "đọc bài viết ra → sửa trong JavaScript → lưu lại", hai request chạy cùng lúc sẽ cùng đọc bản cũ
// rồi ghi đè lên nhau → mất cảm xúc / mất phiếu bầu.
// Cách giải quyết: gửi cho MongoDB một CÔNG THỨC (gọi là "pipeline") để nó tự tính giá trị mới ngay trên bản ghi.
// MongoDB làm lần lượt từng công thức một nên không ai ghi đè lên ai.
//
// Cách đọc công thức, so với JavaScript quen thuộc:
//   '$reactions'                        → trường reactions của bản ghi
//   { $ifNull: [a, b] }                 → a ?? b
//   { $filter: { input: list, cond } }  → list.filter(...)        ('$$this' là phần tử đang xét)
//   { $map: { input: list, in } }       → list.map(...)
//   { $concatArrays: [a, b] }           → [...a, ...b]
//   { $in: [x, list] }                  → list.includes(x)
//   { $cond: [điều kiện, A, B] }        → điều kiện ? A : B
//
// Dùng: Model.updateOne({ _id }, congThuc, { updatePipeline: true })

function toObjectId(id: string) {
  return new mongoose.Types.ObjectId(id);
}

/** Trong một mảng dạng [{ userId, type }]: các phần tử của người khác / của mình. */
function ofOthers(list: object, me: unknown) {
  return { $filter: { input: list, cond: { $ne: ['$$this.userId', me] } } };
}

function ofMine(list: object, me: unknown) {
  return { $filter: { input: list, cond: { $eq: ['$$this.userId', me] } } };
}

/** Mình có đang thả cảm xúc loại `type` trong mảng này không. */
function iReactedWith(list: object, me: unknown, type: string) {
  return {
    $in: [type, { $map: { input: ofMine(list, me), as: 'reaction', in: '$$reaction.type' } }],
  };
}

/** Cảm xúc của BÀI VIẾT: bấm lại đúng loại đang chọn thì bỏ; chọn loại khác thì thay; chưa có thì thêm. */
export function togglePostReaction(userId: string, type: string) {
  const me = toObjectId(userId);
  const reactions = { $ifNull: ['$reactions', []] };
  const withoutMine = ofOthers(reactions, me);
  const withMyNewOne = { $concatArrays: [withoutMine, [{ type, userId: me }]] };
  return [{ $set: { reactions: { $cond: [iReactedWith(reactions, me, type), withoutMine, withMyNewOne] } } }];
}

/**
 * Cảm xúc của BÌNH LUẬN: cùng quy tắc như bài viết, nhưng dữ liệu nằm ở HAI mảng:
 * `likes` (chỉ gồm id những người bấm "thích") và `reactions` (các cảm xúc còn lại).
 * Mỗi người chỉ có một cảm xúc, nên luôn gỡ mình khỏi cả hai mảng rồi mới thêm vào đúng một mảng.
 */
export function toggleCommentReaction(userId: string, type: string) {
  const me = toObjectId(userId);
  const likes = { $ifNull: ['$likes', []] };
  const reactions = { $ifNull: ['$reactions', []] };
  const likesWithoutMe = { $filter: { input: likes, cond: { $ne: ['$$this', me] } } };
  const reactionsWithoutMine = ofOthers(reactions, me);

  if (type === 'like') {
    const likesWithMe = { $concatArrays: [likesWithoutMe, [me]] };
    const newLikes = { $cond: [{ $in: [me, likes] }, likesWithoutMe, likesWithMe] };
    return [{ $set: { likes: newLikes, reactions: reactionsWithoutMine } }];
  }
  const reactionsWithMine = { $concatArrays: [reactionsWithoutMine, [{ type, userId: me }]] };
  const newReactions = { $cond: [iReactedWith(reactions, me, type), reactionsWithoutMine, reactionsWithMine] };
  return [{ $set: { likes: likesWithoutMe, reactions: newReactions } }];
}

/** Cảm xúc của STORY: cùng quy tắc, nhưng mỗi phần tử có dạng { user, emoji, reactedAt }. */
export function toggleStoryReaction(userId: string, emoji: string) {
  const me = toObjectId(userId);
  const reactions = { $ifNull: ['$reactions', []] };
  const mine = { $filter: { input: reactions, cond: { $eq: ['$$this.user', me] } } };
  const withoutMine = { $filter: { input: reactions, cond: { $ne: ['$$this.user', me] } } };
  const withMyNewOne = { $concatArrays: [withoutMine, [{ user: me, emoji, reactedAt: '$$NOW' }]] };
  const myEmojis = { $map: { input: mine, as: 'reaction', in: '$$reaction.emoji' } };
  return [{ $set: { reactions: { $cond: [{ $in: [emoji, myEmojis] }, withoutMine, withMyNewOne] } } }];
}

/** Bình chọn: gỡ phiếu cũ của mình ở mọi lựa chọn, rồi thêm phiếu vào các lựa chọn có vị trí nằm trong `picks` (vd [0, 2]). */
export function replaceVotes(userId: string, picks: number[]) {
  const me = toObjectId(userId);
  const votesWithoutMe = { $setDifference: ['$$option.votes', [me]] };
  const votesWithMe = { $concatArrays: [votesWithoutMe, [me]] };
  const isPicked = { $in: ['$$index', picks] };
  const newOption = { text: '$$option.text', votes: { $cond: [isPicked, votesWithMe, votesWithoutMe] } };
  const options = {
    $map: {
      input: { $range: [0, { $size: '$poll.options' }] }, // 0, 1, 2... = vị trí của từng lựa chọn
      as: 'index',
      in: { $let: { vars: { option: { $arrayElemAt: ['$poll.options', '$$index'] } }, in: newOption } },
    },
  };
  return [{ $set: { 'poll.options': options } }];
}

/** Giảm một bộ đếm đi `amount` nhưng không để xuống dưới 0. */
export function decreaseCounter(field: string, amount: number) {
  const newValue = { $subtract: [{ $ifNull: [`$${field}`, 0] }, amount] };
  return [{ $set: { [field]: { $max: [0, newValue] } } }];
}
