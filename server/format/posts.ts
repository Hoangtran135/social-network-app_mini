import { Doc, getId, notEmpty } from './common';
import { userToJson } from './users';

// Bài viết, thăm dò ý kiến, bình luận, story → JSON.

/** viewerId: người đang xem, để biết họ đã lưu bài này chưa (isSaved). */
export function postToJson(p: Doc, viewerId?: string) {
  return {
    id: getId(p),
    author: userToJson(p.author),
    wallOwnerId: p.wallOwner ? getId(p.wallOwner) : undefined,
    wallOwnerName: p.wallOwner?.name,
    content: p.content,
    images: notEmpty(p.images),
    video: p.video || undefined,
    topics: p.topics || [],
    poll: p.poll?.options?.length ? pollToJson(p.poll, viewerId) : undefined,
    announcement: p.announcement || undefined,
    privacy: p.privacy,
    feeling: p.feeling,
    location: p.location,
    taggedUsers: (p.taggedUsers || []).map(userToJson).filter(Boolean),
    createdAt: p.createdAt,
    updatedAt: p.editedAt,
    editHistory: notEmpty((p.editHistory || []).map((h: Doc) => ({ content: h.content, editedAt: h.editedAt }))),
    hashtags: notEmpty(p.hashtags),
    commentsDisabled: !!p.commentsDisabled,
    reactions: (p.reactions || []).map((r: Doc) => ({ type: r.type, userId: getId(r.userId), userName: r.userId?.name })),
    commentsCount: p.commentsCount || 0,
    sharesCount: p.sharesCount || 0,
    pinned: p.pinned,
    pinnedCommentId: p.pinnedComment ? getId(p.pinnedComment) : undefined,
    // Bài trong nhóm: id + tên nhóm (khi đã populate) + trạng thái duyệt
    groupId: p.group ? getId(p.group) : undefined,
    groupName: p.group?.name,
    groupAvatar: p.group?.avatar,
    groupStatus: p.group ? p.groupStatus : undefined,
    // Bài đăng với tư cách Trang: hiển thị trang thay cho người đăng
    pageId: p.page ? getId(p.page) : undefined,
    pageName: p.page?.name,
    pageAvatar: p.page?.avatar,
    kind: p.kind === 'reel' ? 'reel' : undefined,
    viewsCount: p.kind === 'reel' ? p.viewsCount || 0 : undefined,
    isSaved: viewerId ? (p.savedBy || []).some((u: Doc) => getId(u) === viewerId) : false,
  };
}

/**
 * Thăm dò ý kiến: chỉ trả SỐ LƯỢNG bình chọn của từng lựa chọn (không lộ ai chọn gì) + lựa chọn của người xem (myVotes).
 * Không có người xem (dùng cho sự kiện realtime gửi chung) thì myVotes rỗng — giao diện giữ lại lựa chọn của chính mình.
 */
function pollToJson(poll: Doc, viewerId?: string) {
  const options = poll.options.map((o: Doc) => ({ text: o.text, votes: o.votes.length }));
  // Vị trí các lựa chọn người xem đã bầu, vd [0, 2]
  const myVotes: number[] = [];
  if (viewerId) {
    poll.options.forEach((o: Doc, i: number) => {
      if (o.votes.some((v: Doc) => getId(v) === viewerId)) myVotes.push(i);
    });
  }
  const voters = new Set(poll.options.flatMap((o: Doc) => o.votes.map(getId)));
  return { options, multiple: !!poll.multiple, endsAt: poll.endsAt ? new Date(poll.endsAt).toISOString() : undefined, totalVoters: voters.size, myVotes };
}

export function commentToJson(c: Doc) {
  return {
    id: getId(c),
    postId: getId(c.post),
    author: userToJson(c.author),
    content: c.content,
    image: c.image,
    taggedUsers: (c.taggedUsers || []).map(userToJson).filter(Boolean),
    createdAt: c.createdAt,
    likes: (c.likes || []).map(getId),
    // Gộp "thích" và các cảm xúc khác thành một danh sách: [{ type, userId }]
    reactions: [
      ...(c.likes || []).map((id: Doc) => ({ type: 'like', userId: getId(id) })),
      ...(c.reactions || []).map((r: Doc) => ({ type: r.type, userId: getId(r.userId) })),
    ],
    editedAt: c.editedAt,
    parentId: c.parent ? getId(c.parent) : undefined,
  };
}

/**
 * Story. Chỉ CHỦ story biết ai đã xem / thả cảm xúc; người khác chỉ nhận lượt xem và cảm xúc của chính họ (đủ để biết "mình đã xem chưa").
 * viewerId: người sẽ nhận dữ liệu này; bỏ trống (bản gửi realtime cho nhiều người) thì không kèm ai cả.
 */
export function storyToJson(s: Doc, viewerId = '') {
  const isOwner = getId(s.user) === viewerId;
  const canSee = (entry: Doc) => isOwner || getId(entry.user) === viewerId;
  return {
    id: getId(s),
    user: userToJson(s.user),
    type: s.type,
    privacy: s.privacy || 'public',
    mediaUrl: s.mediaUrl,
    textContent: s.textContent,
    backgroundGradient: s.backgroundGradient,
    createdAt: s.createdAt,
    expiresAt: s.expiresAt,
    reactions: (s.reactions || []).filter(canSee).map((r: Doc) => ({ userId: getId(r.user), userName: r.user?.name, avatar: r.user?.avatar, emoji: r.emoji })),
    viewers: (s.viewers || []).filter(canSee).map((v: Doc) => ({
      userId: getId(v.user),
      userName: v.user?.name,
      avatar: v.user?.avatar,
      viewedAt: v.viewedAt,
    })),
  };
}
