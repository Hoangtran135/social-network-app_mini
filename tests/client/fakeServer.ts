import { seedAdmin, registerAdminRoutes, type AdminDb } from './fakeAdmin';
import type { GroupEvent, PageInsights, PageRole, Poll, PageReview, ScheduledPost, Trending, User, Post, Comment, Story, Conversation, Message, FriendRequest, NotificationItem, Group, GroupMember, Page } from '../../src/types';
import { topicLabel } from '../../src/utils/topics';

// BACKEND GIẢ trong bộ nhớ cho test giao diện: thay module src/utils/api + src/utils/socket.
// Nó mô phỏng các endpoint mà frontend gọi, đủ trung thực để test cả luồng (đăng nhập → xem bảng tin → đăng bài → bình luận...).
// Dùng trong test:
//   vi.mock('../../src/utils/api', async () => (await import('./fakeServer')).apiModule);
//   vi.mock('../../src/utils/socket', async () => (await import('./fakeServer')).socketModule);

export class ApiError extends Error {
  constructor(public status: number, message: string, public code?: string) {
    super(message);
  }
}

let seq = 1000;
const nextId = (prefix: string) => `${prefix}${++seq}`;
const iso = (minutesAgo = 0) => new Date(Date.now() - minutesAgo * 60_000).toISOString();

export const makeUser = (id: string, name: string, extra: Partial<User> = {}): User => ({
  id, name, username: name.toLowerCase().replace(/\s+/g, ''), email: `${id}@test.vn`, avatar: `/avatars/${id}.png`,
  joinDate: '2024-01-15T00:00:00.000Z', friendsCount: 0, isOnline: false, ...extra,
});

interface Db {
  me: User; users: User[]; friends: string[]; posts: Post[]; comments: Comment[]; stories: Story[];
  requestsIn: FriendRequest[]; requestsOut: FriendRequest[]; conversations: Conversation[]; messages: Record<string, Message[]>;
  notifications: NotificationItem[]; blocked: string[]; hidden: string[]; following: string[]; passwords: Record<string, string>; failNext: Set<string>; tokenExpired: boolean;
  pages: Page[]; pageFollowers: User[]; pageFollows: string[]; pageAdmins: Record<string, string[]>;
  pageRoles: Record<string, Record<string, 'editor' | 'moderator'>>; // biên tập viên / kiểm duyệt viên theo id trang
  scheduled: Record<string, ScheduledPost[]>; // bài hẹn giờ theo id trang
  pageInvites: { pageId: string; userId: string }[];
  admin: AdminDb;
  suggestionReasons: Record<string, string[]>;
  trending: Trending;
  reviews: Record<string, PageReview[]>; // đánh giá theo id trang
  events: Record<string, GroupEvent[]>; // sự kiện theo id nhóm hoặc id trang
  insights: PageInsights; // thống kê trả về cho mọi trang
  groups: Group[]; members: Record<string, GroupMember[]>; reports: { id: string; groupId: string; postId: string; reporterId: string; reason: string }[];
}

export const calls: { method: string; path: string; body?: unknown }[] = [];
/** Các sự kiện socket mà trình duyệt GỬI LÊN server (typing, message:delivered...). */
export const emitted: { event: string; payload: unknown }[] = [];
export const db = {} as Db;

/** Dựng lại dữ liệu mặc định: tôi (u1) có 2 bạn (f1 online, f2), 1 người lạ (s1), 1 lời mời đến (s2), 1 lời mời đi (s3), vài bài viết. */
export function resetDb() {
  seq = 1000;
  calls.length = 0;
  emitted.length = 0;
  const me = makeUser('u1', 'Trần Xuân Hoàng', { bio: 'Sinh viên', workplace: 'FPT', education: 'Bách Khoa', location: 'Hà Nội', website: 'example.com' });
  const f1 = makeUser('f1', 'Bạn Một', { isOnline: true, location: 'Đà Nẵng' });
  const f2 = makeUser('f2', 'Bạn Hai');
  const s1 = makeUser('s1', 'Người Lạ');
  const s2 = makeUser('s2', 'Người Mời', { workplace: 'VNG' });
  const s3 = makeUser('s3', 'Người Được Mời');
  const post = (id: string, author: User, content: string, extra: Partial<Post> = {}): Post => ({
    id, author, content, privacy: 'public', createdAt: iso(60), reactions: [], commentsCount: 0, sharesCount: 0, isSaved: false, pinned: false, ...extra,
  });
  Object.assign(db, {
    me: { ...me, blockedUserIds: [] },
    users: [me, f1, f2, s1, s2, s3],
    friends: ['f1', 'f2'],
    posts: [
      post('p1', f1, 'Bài của bạn một', { createdAt: iso(5), images: ['/img/1.png'], topics: ['du-lich'] }),
      post('p2', me, 'Bài của tôi', { createdAt: iso(30), reactions: [{ type: 'like', userId: 'f1', userName: 'Bạn Một' }], commentsCount: 1 }),
      post('p3', s1, 'Bài của người lạ', { createdAt: iso(90), topics: ['lam-dep', 'thu-cung'] }),
      post('p4', f2, 'Bài của bạn hai (chỉ bạn bè)', { createdAt: iso(120), privacy: 'friends' }),
    ],
    comments: [{ id: 'c1', postId: 'p2', author: f1, content: 'Bình luận đầu tiên', createdAt: iso(20), likes: [] }],
    stories: [{ id: 'st1', user: f1, type: 'text', privacy: 'public', textContent: 'Story của bạn một', backgroundGradient: 'from-a to-b', createdAt: iso(10), expiresAt: iso(-1000), viewers: [] }],
    requestsIn: [{ id: 'r1', sender: s2, receiverId: 'u1', createdAt: iso(3) }],
    requestsOut: [{ id: 'r2', sender: me, receiverId: 's3', receiver: s3, createdAt: iso(4) }],
    conversations: [{ id: 'cv1', isGroup: false, participants: [me, f1], nicknames: {}, unreadCount: 2, updatedAt: iso(2) }],
    messages: {
      cv1: [
        { id: 'm1', conversationId: 'cv1', kind: 'text', senderId: 'f1', senderName: 'Bạn Một', senderAvatar: '/avatars/f1.png', content: 'Xin chào', createdAt: iso(3), isRead: false },
        { id: 'm2', conversationId: 'cv1', kind: 'text', senderId: 'u1', senderName: 'Trần Xuân Hoàng', senderAvatar: '/avatars/u1.png', content: 'Chào bạn', createdAt: iso(2), isRead: true },
      ],
    },
    notifications: [
      { id: 'n1', userId: 'u1', actor: f1, type: 'like', content: 'đã thả cảm xúc về bài viết của bạn', targetId: 'p2', targetType: 'post', isRead: false, createdAt: iso(1) },
      { id: 'n2', userId: 'u1', actor: s2, type: 'friend_request', content: 'đã gửi lời mời kết bạn', targetId: 's2', targetType: 'profile', isRead: false, createdAt: iso(3) },
      { id: 'n3', userId: 'u1', actor: f2, type: 'comment', content: 'đã bình luận bài viết của bạn', targetId: 'p2', targetType: 'post', isRead: true, createdAt: iso(50) },
      { id: 'n4', userId: 'u1', actor: f2, type: 'friend_accept', content: 'đã chấp nhận lời mời', targetId: 'f2', targetType: 'profile', isRead: true, createdAt: iso(70) },
    ],
    blocked: [],
    hidden: [],
    following: [],
    passwords: { 'u1@test.vn': 'secret123' },
    failNext: new Set<string>(),
    tokenExpired: false, // true = token trong máy đã hết hạn → GET /auth/me trả 401
    admin: seedAdmin(),
    suggestionReasons: { s1: ['2 bạn chung', 'Cùng quan tâm: Làm đẹp'] } as Record<string, string[]>,
    trending: { topics: [{ id: 'lam-dep', label: 'Làm đẹp', count: 5 }, { id: 'du-lich', label: 'Du lịch', count: 3 }], hashtags: [{ tag: 'dulich', count: 4 }] } as Trending,
    reviews: {} as Record<string, PageReview[]>,
    events: {} as Record<string, GroupEvent[]>,
    insights: { followers: [], comments: [], newFollowers: 0, totals: { followers: 0, posts: 0, reactions: 0, comments: 0, shares: 0 }, topPosts: [], rating: { avg: 0, count: 0 } } as PageInsights,
    ...seedGroups(me, f1, f2, s1, s2),
    ...seedPages(me, f1, f2),
  });
  db.posts.push(...seedReels(f1, s1));
  conversationsFix();
}
/** Dữ liệu Trang mặc định: pg1 "Trang Công Nghệ" (f1 là chủ, tôi chưa theo dõi); pg2 "Tiệm Của Tôi" (tôi là chủ, f2 là quản trị viên); pg3 "Trang Đã Theo Dõi" (f2 là chủ, tôi đang theo dõi). */
function seedPages(me: User, f1: User, f2: User) {
  const base = { category: 'business', description: '', followersCount: 0, createdAt: iso(2000), myRole: null, isFollowing: false } as const;
  const pages: Page[] = [
    { ...base, id: 'pg1', name: 'Trang Công Nghệ', ownerId: f1.id, followersCount: 5, description: 'Tin công nghệ mỗi ngày', website: 'https://cn.example' },
    { ...base, id: 'pg2', name: 'Tiệm Của Tôi', ownerId: me.id, followersCount: 1, category: 'brand', address: 'Hà Nội' },
    { ...base, id: 'pg3', name: 'Trang Đã Theo Dõi', ownerId: f2.id, followersCount: 9 },
  ];
  return {
    pages,
    pageFollowers: [f2],
    pageFollows: ['pg3'],
    pageAdmins: { pg2: [f2.id] } as Record<string, string[]>,
    pageRoles: {} as Db['pageRoles'],
    scheduled: {} as Db['scheduled'],
    pageInvites: [] as Db['pageInvites'],
  };
}

/** Hai reel mặc định: của bạn một (công khai) và của người lạ (công khai). */
function seedReels(f1: User, s1: User): Post[] {
  const reel = (id: string, author: User, caption: string): Post => ({ id, author, content: caption, video: `/videos/${id}.mp4`, privacy: 'public', createdAt: iso(10), reactions: [], commentsCount: 0, sharesCount: 0, kind: 'reel', viewsCount: 3 });
  return [reel('rl1', f1, 'Reel của bạn một #vui'), reel('rl2', s1, 'Reel của người lạ')];
}

/** Dữ liệu nhóm mặc định: g1 công khai (tôi là CHỦ NHÓM, f2 quản trị viên, f1 thành viên); g2 riêng tư có câu hỏi + duyệt bài (f1 là chủ, tôi CHƯA tham gia, s2 đang chờ duyệt); g3 công khai (tôi là thành viên thường). */
function seedGroups(me: User, f1: User, f2: User, s1: User, s2: User) {
  const base = { rules: [] as string[], joinQuestions: [] as string[], postApproval: false, description: '', membersCount: 0, createdAt: iso(1000), myRole: null, myStatus: null } as const;
  const groups: Group[] = [
    { ...base, id: 'g1', name: 'Nhóm Công Khai', privacy: 'public', ownerId: me.id, description: 'Nơi giao lưu mở', rules: ['Tôn trọng nhau', 'Không spam'] },
    { ...base, id: 'g2', name: 'Nhóm Riêng Tư', privacy: 'private', ownerId: f1.id, joinQuestions: ['Bạn là ai?'], postApproval: true, description: 'Chỉ thành viên' },
    { ...base, id: 'g3', name: 'Nhóm Của Bạn Một', privacy: 'public', ownerId: f1.id },
  ];
  const mem = (user: User, role: GroupMember['role'], status: GroupMember['status'] = 'active', answers?: GroupMember['answers']): GroupMember => ({ user, role, status, joinedAt: iso(500), answers });
  const members: Record<string, GroupMember[]> = {
    g1: [mem(me, 'owner'), mem(f2, 'admin'), mem(f1, 'member')],
    g2: [mem(f1, 'owner'), mem(f2, 'member'), mem(s2, 'member', 'pending', [{ question: 'Bạn là ai?', answer: 'Tôi là bạn của Hai' }])],
    g3: [mem(f1, 'owner'), mem(me, 'member'), mem(s1, 'member')],
  };
  return { groups, members, reports: [] };
}
const conversationsFix = () => {
  db.conversations[0].lastMessage = db.messages.cv1[1];
};

const byId = (id: string) => db.users.find((u) => u.id === id);
const isFriend = (id: string) => db.friends.includes(id);
const fail = (status: number, message: string): never => {
  throw new ApiError(status, message);
};
const publicUser = (u: User) => u;

type Handler = (m: RegExpMatchArray, body: any, q: URLSearchParams) => unknown; // eslint-disable-line @typescript-eslint/no-explicit-any
const routes: [string, RegExp, Handler][] = [];
const route = (method: string, pattern: string, handler: Handler) => routes.push([method, new RegExp(`^${pattern}$`), handler]);

// ---------- Tài khoản ----------
route('GET', '/auth/me', () => {
  if (!token || db.tokenExpired) fail(401, 'Phiên đăng nhập không hợp lệ hoặc đã hết hạn.');
  return { user: db.me };
});
route('POST', '/auth/login', (_m, b) => {
  const user = db.users.find((u) => u.email === String(b.email).toLowerCase());
  if (!user || db.passwords[user.email!] !== b.password) fail(401, 'Email hoặc mật khẩu không chính xác.');
  if (user!.email === 'banned@test.vn') throw new ApiError(403, 'Tài khoản của bạn đã bị khoá. Lý do: Spam', 'banned');
  db.me = { ...user!, blockedUserIds: db.blocked };
  return { token: 'token-' + user!.id, user: db.me };
});
route('POST', '/auth/register', (_m, b) => {
  if (db.users.some((u) => u.email === b.email || u.username === b.username)) fail(409, 'Email hoặc username đã được sử dụng.');
  const user = makeUser(nextId('n'), b.name, { username: b.username, email: b.email, birthDate: b.birthDate, gender: b.gender, interests: [], purposes: [] });
  db.users.push(user);
  db.passwords[b.email] = b.password;
  db.me = { ...user, blockedUserIds: [] };
  return { token: 'token-' + user.id, user: db.me };
});
route('POST', '/auth/logout', () => ({ ok: true }));
route('POST', '/auth/forgot-password', () => ({ ok: true }));
route('POST', '/auth/reset-password', (_m, b) => {
  if (b.token !== 'good-token') fail(400, 'Liên kết đặt lại mật khẩu không hợp lệ hoặc đã hết hạn.');
  return { ok: true };
});

// ---------- Người dùng ----------
route('GET', '/users', (_m, _b, q) => {
  const term = (q.get('q') || '').toLowerCase();
  const users = db.users.filter((u) => !term || `${u.name} ${u.username}`.toLowerCase().includes(term)).slice(0, Number(q.get('limit')) || 60);
  return { users, total: users.length };
});
route('GET', '/users/me/following', () => ({ users: db.following.map(byId) }));
route('GET', '/users/([^/]+)/follow-stats', (m) => ({
  followersCount: 2 + (db.following.includes(m[1]) ? 1 : 0),
  followingCount: m[1] === db.me.id ? db.following.length : 5,
  isFollowing: db.following.includes(m[1]),
}));
route('POST', '/users/([^/]+)/follow', (m) => {
  if (!db.following.includes(m[1])) db.following.push(m[1]);
  return { ok: true, isFollowing: true, followersCount: 3 };
});
route('DELETE', '/users/([^/]+)/follow', (m) => {
  db.following = db.following.filter((id) => id !== m[1]);
  return { ok: true, isFollowing: false, followersCount: 2 };
});
route('GET', '/users/me/blocked', () => ({ users: db.users.filter((u) => db.blocked.includes(u.id)) }));
route('GET', '/users/([^/]+)', (m) => {
  const user = byId(m[1]);
  if (!user || db.blocked.includes(user.id)) fail(404, 'Không tìm thấy người dùng.');
  return { user: publicUser(user!) };
});
route('PATCH', '/users/me', (_m, b) => {
  db.me = { ...db.me, ...b };
  db.users = db.users.map((u) => (u.id === db.me.id ? db.me : u));
  return { user: db.me };
});
route('PATCH', '/users/me/password', (_m, b) => {
  if (b.currentPassword !== db.passwords[db.me.email!]) fail(400, 'Mật khẩu hiện tại không chính xác.');
  db.passwords[db.me.email!] = b.newPassword;
  return { ok: true, token: 'token-moi' };
});
route('POST', '/users/([^/]+)/block', (m) => {
  db.blocked.push(m[1]);
  db.friends = db.friends.filter((f) => f !== m[1]);
  db.me = { ...db.me, blockedUserIds: [...db.blocked] };
  return { user: db.me };
});
route('DELETE', '/users/([^/]+)/block', (m) => {
  db.blocked = db.blocked.filter((b) => b !== m[1]);
  db.me = { ...db.me, blockedUserIds: [...db.blocked] };
  return { user: db.me };
});

// ---------- Bài viết ----------
const withSaved = (p: Post) => ({ ...p });
/** Thăm dò mới từ dữ liệu đăng bài: 0 phiếu, hạn tính từ bây giờ. */
const fakePoll = (b: { options: string[]; multiple?: boolean; durationHours?: number }): Poll => ({
  options: b.options.map((text) => ({ text, votes: 0 })),
  multiple: !!b.multiple,
  endsAt: b.durationHours ? new Date(Date.now() + b.durationHours * 3_600_000).toISOString() : undefined,
  totalVoters: 0,
  myVotes: [],
});
const findPost = (id: string) => db.posts.find((p) => p.id === id) || fail(404, 'Không tìm thấy bài viết.');
const newestFirst = (a: Post, b: Post) => b.createdAt.localeCompare(a.createdAt);
const pinnedFirst = (a: Post, b: Post) => Number(!!b.announcement) - Number(!!a.announcement) || Number(!!b.pinned) - Number(!!a.pinned) || newestFirst(a, b);
/** Cắt một trang theo ?limit= & ?skip=, kèm tổng số bài (giống server). */
const postPage = (list: Post[], q: URLSearchParams) => {
  const skip = Number(q.get('skip')) || 0;
  const limit = Number(q.get('limit')) || 30;
  return { posts: list.slice(skip, skip + limit).map(withSaved), total: list.length };
};
route('GET', '/posts', (_m, _b, q) => {
  // (reel và bài nhóm không có ở bảng tin chung — giống server)
  const tag = q.get('tag')?.toLowerCase();
  const before = q.get('before');
  const list = db.posts
    .filter((p) => !p.groupId && !p.kind && !db.blocked.includes(p.author.id) && !db.hidden.includes(p.id))
    .filter((p) => (!tag || (p.hashtags || []).includes(tag)) && (!before || p.createdAt < before))
    .sort(newestFirst);
  return postPage(list, q);
});
route('GET', '/posts/saved', (_m, _b, q) => postPage(db.posts.filter((p) => p.isSaved && !p.groupId).sort(newestFirst), q));
route('GET', '/users/([^/]+)/posts', (m, _b, q) => {
  const user = byId(m[1]);
  if (!user || db.blocked.includes(user.id)) fail(404, 'Không tìm thấy người dùng.');
  const onProfile = (p: Post) => p.author.id === m[1] || p.wallOwnerId === m[1];
  return postPage(db.posts.filter((p) => onProfile(p) && !p.groupId && !p.pageId && !p.kind && !db.hidden.includes(p.id)).sort(pinnedFirst), q);
});
/** Nguồn bài và lý do bài hiện trên bảng tin (đơn giản hơn server: chỉ đủ để thử giao diện). */
const feedInfo = (p: Post, matched: string[]): Pick<Post, 'feedSource' | 'why'> => {
  if (p.groupId) return { feedSource: 'group', why: ['Bài trong nhóm bạn đã tham gia'] };
  if (p.pageId && db.pageFollows.includes(p.pageId)) return { feedSource: 'page', why: ['Bạn đang theo dõi trang này'] };
  if (p.author.id === db.me.id) return { feedSource: 'own', why: ['Bài của bạn'] };
  if (db.friends.includes(p.author.id)) return { feedSource: 'friend', why: ['Bài của bạn bè'] };
  if (db.following.includes(p.author.id)) return { feedSource: 'following', why: ['Bạn đang theo dõi người đăng'] };
  if (matched.length > 0) return { feedSource: 'interest', why: [`Bạn quan tâm ${matched.map(topicLabel).join(', ')}`] };
  return { feedSource: 'suggested', why: ['Gợi ý chung dành cho bạn'] };
};
/** Bảng tin trang chủ: bài có nhãn lên trước (giống server xếp theo sở thích); matchedTopics = các nhãn của bài trùng sở thích của tôi. */
route('GET', '/posts/recommended', (_m, _b, q) => {
  const skip = Number(q.get('skip')) || 0;
  const limit = Number(q.get('limit')) || 20;
  const mine = db.me.interests ?? [];
  const ranked = db.posts
    // giống server: có cả bài của chính mình và bài đã duyệt của nhóm mình đang ở; bỏ người bị chặn, bài đã ẩn, reel
    .filter((p) => !p.kind && !db.blocked.includes(p.author.id) && !db.hidden.includes(p.id))
    .filter((p) => !p.groupId || (p.groupStatus !== 'pending' && gMembership(findGroup(p.groupId))?.status === 'active'))
    .map((p) => {
      const matchedTopics = (p.topics ?? []).filter((t) => mine.includes(t));
      return { ...withSaved(p), matchedTopics, ...feedInfo(p, matchedTopics) };
    })
    .sort((a, b) => b.matchedTopics.length - a.matchedTopics.length);
  return { posts: ranked.slice(skip, skip + limit), hasMore: skip + limit < ranked.length };
});
route('GET', '/posts/([^/]+)', (m) => ({ post: withSaved(findPost(m[1])) }));
route('POST', '/posts', (_m, b) => {
  const wall = b.wallOwnerId ? byId(b.wallOwnerId) : undefined;
  const post: Post = {
    id: nextId('p'), author: db.me, content: b.content, images: b.images?.length ? b.images : undefined, video: b.video, privacy: b.privacy || 'public',
    feeling: b.feeling, createdAt: iso(0), reactions: [], commentsCount: 0, sharesCount: 0, isSaved: false, pinned: false,
    topics: b.topics ?? [], poll: b.poll ? fakePoll(b.poll) : undefined, location: b.location, hashtags: (String(b.content).match(/(?:^|\s)#([\p{L}\p{N}_]+)/gu) || []).map((t: string) => t.trim().slice(1).toLowerCase()), commentsDisabled: false,
    wallOwnerId: wall?.id, wallOwnerName: wall?.name, taggedUsers: (b.taggedUserIds || []).map(byId).filter(Boolean) as User[],
  };
  db.posts.unshift(post);
  return { post };
});
route('PATCH', '/posts/([^/]+)', (m, b) => {
  const post = findPost(m[1]);
  if (b.content !== undefined && b.content !== post.content) post.editHistory = [...(post.editHistory || []), { content: post.content, editedAt: iso(0) }];
  Object.assign(post, b, { updatedAt: iso(0) });
  return { post };
});
route('DELETE', '/posts/([^/]+)', (m) => {
  db.posts = db.posts.filter((p) => p.id !== m[1]);
  return { ok: true };
});
route('POST', '/posts/([^/]+)/react', (m, b) => {
  const post = findPost(m[1]);
  const mine = post.reactions.find((r) => r.userId === db.me.id);
  post.reactions = post.reactions.filter((r) => r.userId !== db.me.id);
  if (!mine || mine.type !== b.type) post.reactions.push({ type: b.type, userId: db.me.id, userName: db.me.name });
  return { post };
});
route('POST', '/posts/([^/]+)/pin', (m) => {
  const post = findPost(m[1]);
  post.pinned = !post.pinned;
  return { post };
});
route('POST', '/posts/([^/]+)/toggle-comments', (m) => {
  const post = findPost(m[1]);
  post.commentsDisabled = !post.commentsDisabled;
  return { post };
});
route('POST', '/posts/([^/]+)/pin-comment', (m, b) => {
  const post = findPost(m[1]);
  post.pinnedCommentId = post.pinnedCommentId === b.commentId ? undefined : b.commentId;
  return { post };
});
route('POST', '/posts/([^/]+)/hide', (m) => {
  db.hidden.push(m[1]);
  return { ok: true };
});
route('DELETE', '/posts/([^/]+)/hide', (m) => {
  db.hidden = db.hidden.filter((id) => id !== m[1]);
  return { ok: true };
});
route('POST', '/posts/([^/]+)/save', (m) => {
  const post = findPost(m[1]);
  post.isSaved = !post.isSaved;
  return { post };
});
route('POST', '/posts/([^/]+)/share', (m, b) => {
  const original = findPost(m[1]);
  original.sharesCount++;
  const post: Post = { id: nextId('p'), author: db.me, content: `${b.message ? `${b.message}\n\n` : ''}[Chia sẻ]: ${original.content}`, privacy: 'public', createdAt: iso(0), reactions: [], commentsCount: 0, sharesCount: 0 };
  db.posts.unshift(post);
  return { post };
});

// ---------- Bình luận ----------
route('GET', '/comments', (_m, _b, q) => ({ comments: db.comments.filter((c) => c.postId === q.get('postId')) }));
/** Giống server: bình luận có tối đa 3 cấp; trả lời một bình luận cấp 3 thì câu mới xếp dưới bình luận cấp 2 của nó. */
const replyParentId = (parentId?: string) => {
  const parent = db.comments.find((c) => c.id === parentId);
  const grandParent = db.comments.find((c) => c.id === parent?.parentId);
  if (grandParent?.parentId) return parent?.parentId;
  return parentId;
};
route('POST', '/comments', (_m, b) => {
  if (db.posts.find((p) => p.id === b.postId)?.commentsDisabled) fail(403, 'Chủ bài viết đã tắt bình luận.');
  const comment: Comment = { id: nextId('c'), postId: b.postId, author: db.me, content: b.content, image: b.image, createdAt: iso(0), likes: [], parentId: replyParentId(b.parentId), taggedUsers: (b.taggedUserIds || []).map(byId).filter(Boolean) as User[] };
  db.comments.push(comment);
  return { comment };
});
route('DELETE', '/comments/([^/]+)', (m) => {
  const before = db.comments.length;
  const replyIds = db.comments.filter((c) => c.parentId === m[1]).map((c) => c.id);
  db.comments = db.comments.filter((c) => c.id !== m[1] && c.parentId !== m[1] && !replyIds.includes(c.parentId ?? '')); // xoá luôn câu trả lời cấp 2, 3
  return { ok: true, removedCount: before - db.comments.length };
});
route('PATCH', '/comments/([^/]+)', (m, b) => {
  const comment = db.comments.find((c) => c.id === m[1]) || fail(404, 'Không tìm thấy bình luận.');
  comment.content = b.content;
  comment.editedAt = iso(0);
  return { comment };
});
route('POST', '/comments/([^/]+)/react', (m, b) => {
  const comment = db.comments.find((c) => c.id === m[1]) || fail(404, 'Không tìm thấy bình luận.');
  const me = db.me.id;
  const all = comment.reactions ?? comment.likes.map((userId) => ({ type: 'like' as const, userId }));
  const current = all.find((r) => r.userId === me)?.type;
  comment.reactions = all.filter((r) => r.userId !== me);
  comment.likes = comment.likes.filter((id) => id !== me);
  if (current !== b.type) {
    comment.reactions.push({ type: b.type, userId: me });
    if (b.type === 'like') comment.likes.push(me);
  }
  return { comment };
});

// ---------- Story ----------
route('GET', '/stories', (_m, _b, q) => {
  const skip = Number(q.get('skip') || 0);
  const end = skip + Number(q.get('limit') || 20);
  return { stories: db.stories.slice(skip, end), hasMore: end < db.stories.length };
});
route('POST', '/stories', (_m, b) => {
  const story: Story = { id: nextId('st'), user: db.me, type: b.type, privacy: b.privacy, mediaUrl: b.mediaUrl, textContent: b.textContent, backgroundGradient: b.backgroundGradient, createdAt: iso(0), expiresAt: iso(-1000), viewers: [] };
  db.stories.unshift(story);
  return { story };
});
route('DELETE', '/stories/([^/]+)', (m) => {
  db.stories = db.stories.filter((s) => s.id !== m[1]);
  return { ok: true };
});
route('POST', '/stories/([^/]+)/view', (m) => {
  const story = db.stories.find((s) => s.id === m[1])!;
  if (story.user.id !== db.me.id && !story.viewers.some((v) => v.userId === db.me.id)) story.viewers.push({ userId: db.me.id, userName: db.me.name, avatar: db.me.avatar, viewedAt: iso(0) });
  return { story };
});

route('POST', '/stories/([^/]+)/react', (m, b) => {
  const story = db.stories.find((s) => s.id === m[1]) || fail(404, 'Không tìm thấy story.');
  const mine = (story.reactions || []).find((r) => r.userId === db.me.id);
  story.reactions = (story.reactions || []).filter((r) => r.userId !== db.me.id);
  if (mine?.emoji !== b.emoji) story.reactions.push({ userId: db.me.id, userName: db.me.name, avatar: db.me.avatar, emoji: b.emoji });
  return { story };
});

// ---------- Bạn bè ----------
route('GET', '/friends', () => ({ friends: db.friends.map(byId) }));
route('GET', '/friends/of/([^/]+)', (m) => ({ friends: (m[1] === db.me.id ? db.friends : ['f2', 's1']).map(byId) }));
route('GET', '/friends/suggestions', () => ({ users: db.users.map((u) => ({ ...u, suggestionReasons: db.suggestionReasons[u.id] })).filter((u) => u.id !== db.me.id && !isFriend(u.id) && !db.requestsIn.some((r) => r.sender.id === u.id) && !db.requestsOut.some((r) => r.receiverId === u.id) && !db.blocked.includes(u.id)) }));
route('GET', '/friends/requests', () => ({ requests: db.requestsIn }));
route('GET', '/friends/requests/sent', () => ({ requests: db.requestsOut }));
route('POST', '/friends/requests', (_m, b) => {
  const target = byId(b.targetUserId) || fail(404, 'Không tìm thấy người dùng.');
  const request: FriendRequest = { id: nextId('r'), sender: db.me, receiverId: target.id, receiver: target, createdAt: iso(0) };
  db.requestsOut.push(request);
  return { request };
});
route('POST', '/friends/requests/([^/]+)/accept', (m) => {
  const request = db.requestsIn.find((r) => r.id === m[1]) || fail(404, 'Không tìm thấy lời mời.');
  db.requestsIn = db.requestsIn.filter((r) => r.id !== m[1]);
  db.friends.push(request.sender.id);
  return { ok: true };
});
route('POST', '/friends/requests/([^/]+)/reject', (m) => {
  db.requestsIn = db.requestsIn.filter((r) => r.id !== m[1]);
  return { ok: true };
});
route('DELETE', '/friends/requests/([^/]+)', (m) => {
  db.requestsOut = db.requestsOut.filter((r) => r.id !== m[1]);
  return { ok: true };
});
route('DELETE', '/friends/([^/]+)', (m) => {
  db.friends = db.friends.filter((f) => f !== m[1]);
  return { ok: true };
});

// ---------- Tin nhắn ----------
route('GET', '/messages/conversations', () => ({ conversations: db.conversations }));
route('POST', '/messages/conversations', (_m, b) => {
  if (b.participantIds) {
    const conversation: Conversation = { id: nextId('cv'), isGroup: true, name: b.name, avatar: '/group.png', participants: [db.me, ...b.participantIds.map(byId)], nicknames: {}, unreadCount: 0, updatedAt: iso(0) };
    db.conversations.unshift(conversation);
    db.messages[conversation.id] = [];
    return { conversation };
  }
  const other = byId(b.participantId) || fail(404, 'Không tìm thấy người dùng.');
  const existing = db.conversations.find((c) => !c.isGroup && c.participants.some((p) => p.id === other.id));
  if (existing) return { conversation: existing };
  const conversation: Conversation = { id: nextId('cv'), isGroup: false, participants: [db.me, other], nicknames: {}, unreadCount: 0, updatedAt: iso(0) };
  db.conversations.unshift(conversation);
  db.messages[conversation.id] = [];
  return { conversation };
});
const addMessage = (convId: string, data: Partial<Message>): Message => {
  const message: Message = { id: nextId('m'), conversationId: convId, kind: 'text', senderId: db.me.id, senderName: db.me.name, senderAvatar: db.me.avatar, content: '', createdAt: iso(0), isRead: false, ...data };
  (db.messages[convId] ||= []).push(message);
  return message;
};
route('GET', '/messages/conversations/([^/]+)/messages', (m) => {
  const list = db.messages[m[1]] || fail(404, 'Không tìm thấy cuộc trò chuyện.');
  const conv = db.conversations.find((c) => c.id === m[1]);
  if (conv) conv.unreadCount = 0;
  return { messages: list };
});
route('POST', '/messages/conversations/([^/]+)/read', (m) => {
  db.conversations.find((c) => c.id === m[1])!.unreadCount = 0;
  return { ok: true };
});
/** Trích dẫn rút gọn của một tin (giống server): dùng cho tin được trả lời và tin được ghim. */
const quoteOf = (message: Message) => ({
  id: message.id,
  senderId: message.senderId,
  senderName: message.senderName,
  content: message.isRecalled ? '' : message.content,
  hasAttachment: !message.isRecalled && !!message.attachments?.length,
  isRecalled: !!message.isRecalled,
});
const findConversation = (id: string) => db.conversations.find((c) => c.id === id) || fail(404, 'Không tìm thấy cuộc trò chuyện.');
const findChatMessage = (convId: string, id: string) => (db.messages[convId] || []).find((x) => x.id === id) || fail(404, 'Không tìm thấy tin nhắn.');
const systemChange = (convId: string, content: string) => ({ conversation: findConversation(convId), systemMessage: addMessage(convId, { kind: 'system', senderId: '', content }) });
route('POST', '/messages/conversations/([^/]+)/messages', (m, b) => {
  const replied = b.replyToId ? (db.messages[m[1]] || []).find((x) => x.id === b.replyToId) || fail(404, 'Không tìm thấy tin nhắn được trả lời.') : undefined;
  return { message: addMessage(m[1], { content: b.content, attachments: b.attachments, replyTo: replied && quoteOf(replied) }) };
});
route('GET', '/messages/conversations/([^/]+)/messages/search', (m, _b, q) => {
  const text = (q.get('q') || '').trim().toLowerCase();
  const found = (db.messages[m[1]] || []).filter((x) => text && x.kind !== 'system' && !x.isRecalled && x.content.toLowerCase().includes(text));
  return { messages: [...found].reverse() };
});
route('GET', '/messages/conversations/([^/]+)/media', (m) => ({
  media: (db.messages[m[1]] || [])
    .filter((x) => !x.isRecalled)
    .flatMap((x) => (x.attachments || []).map((a) => ({ type: a.type, url: a.url, name: a.name, messageId: x.id, senderName: x.senderName, createdAt: x.createdAt })))
    .reverse(),
}));
route('PATCH', '/messages/conversations/([^/]+)/messages/([^/]+)', (m, b) => {
  const message = findChatMessage(m[1], m[2]);
  Object.assign(message, { content: b.content, editedAt: iso(0) });
  return { message };
});
route('POST', '/messages/conversations/([^/]+)/messages/([^/]+)/pin', (m) => {
  const conversation = findConversation(m[1]);
  const message = findChatMessage(m[1], m[2]);
  const isPinned = conversation.pinnedMessage?.id === message.id;
  conversation.pinnedMessage = isPinned ? undefined : quoteOf(message);
  return systemChange(m[1], isPinned ? `${db.me.name} đã bỏ ghim một tin nhắn.` : `${db.me.name} đã ghim một tin nhắn.`);
});
route('POST', '/messages/conversations/([^/]+)/mute', (m, b) => {
  const conversation = findConversation(m[1]);
  const others = (conversation.mutedBy || []).filter((id) => id !== db.me.id);
  conversation.mutedBy = b.muted ? [...others, db.me.id] : others;
  return { muted: b.muted };
});
route('PATCH', '/messages/conversations/([^/]+)', (m, b) => {
  const conversation = findConversation(m[1]);
  if (b.name) conversation.name = b.name;
  if (b.avatar) conversation.avatar = b.avatar;
  return systemChange(m[1], b.name ? `${db.me.name} đã đổi tên nhóm thành "${b.name}".` : `${db.me.name} đã đổi ảnh nhóm.`);
});
route('POST', '/messages/conversations/([^/]+)/members', (m, b) => {
  const conversation = findConversation(m[1]);
  const users = (b.userIds as string[]).map(byId).filter(Boolean) as User[];
  conversation.participants = [...conversation.participants, ...users];
  return systemChange(m[1], `${db.me.name} đã thêm ${users.map((u) => u.name).join(', ')} vào nhóm.`);
});
route('DELETE', '/messages/conversations/([^/]+)/members/([^/]+)', (m) => {
  const conversation = findConversation(m[1]);
  const target = conversation.participants.find((p) => p.id === m[2]) || fail(404, 'Người này không ở trong nhóm chat.');
  conversation.participants = conversation.participants.filter((p) => p.id !== m[2]);
  return systemChange(m[1], `${db.me.name} đã xoá ${target.name} khỏi nhóm.`);
});
route('POST', '/messages/conversations/([^/]+)/leave', (m) => {
  findConversation(m[1]);
  db.conversations = db.conversations.filter((c) => c.id !== m[1]);
  return { ok: true };
});
route('POST', '/messages/conversations/([^/]+)/share-post', (m, b) => ({ message: addMessage(m[1], { sharedPostId: b.postId }) }));
route('PATCH', '/messages/conversations/([^/]+)/nickname', (m, b) => {
  const conversation = db.conversations.find((c) => c.id === m[1])!;
  conversation.nicknames = { ...conversation.nicknames };
  if (b.nickname) conversation.nicknames[b.userId] = b.nickname;
  else delete conversation.nicknames[b.userId];
  const systemMessage = addMessage(m[1], { kind: 'system', senderId: '', content: b.nickname ? `đã đặt biệt danh "${b.nickname}"` : 'đã xoá biệt danh' });
  return { conversation, systemMessage };
});
route('PATCH', '/messages/conversations/([^/]+)/theme', (m, b) => {
  const conversation = db.conversations.find((c) => c.id === m[1])!;
  conversation.themeColor = b.color;
  const systemMessage = addMessage(m[1], { kind: 'system', senderId: '', content: 'đã đổi màu chủ đề của cuộc trò chuyện.' });
  return { conversation, systemMessage };
});
route('DELETE', '/messages/conversations/([^/]+)/messages/([^/]+)', (m) => {
  const message = db.messages[m[1]].find((x) => x.id === m[2])!;
  Object.assign(message, { isRecalled: true, content: '', attachments: undefined, reactions: undefined });
  const conversation = db.conversations.find((c) => c.id === m[1]);
  if (conversation?.pinnedMessage?.id === message.id) conversation.pinnedMessage = undefined; // tin đang ghim bị thu hồi → bỏ ghim
  return { message };
});
route('POST', '/messages/conversations/([^/]+)/messages/([^/]+)/delete-for-me', (m) => {
  db.messages[m[1]] = (db.messages[m[1]] || []).filter((x) => x.id !== m[2]);
  return { ok: true };
});
route('POST', '/messages/conversations/([^/]+)/messages/([^/]+)/react', (m, b) => {
  const message = db.messages[m[1]].find((x) => x.id === m[2])!;
  const reactions = { ...(message.reactions || {}) };
  if (reactions[db.me.id] === b.emoji) delete reactions[db.me.id];
  else reactions[db.me.id] = b.emoji;
  message.reactions = Object.keys(reactions).length ? reactions : undefined;
  return { message };
});

// ---------- Nhóm giao lưu ----------
// Mô phỏng đúng luật của server: nhóm công khai vào luôn / riêng tư chờ duyệt, vai trò chủ nhóm > quản trị viên > thành viên,
// bài chờ duyệt, báo cáo, và bài nhóm KHÔNG có trong GET /posts (chỉ xem ở trang nhóm).
const gMembership = (g: Group, userId = db.me.id) => db.members[g.id]?.find((m) => m.user.id === userId);
const gRole = (g: Group) => {
  const m = gMembership(g);
  return m?.status === 'active' ? m.role : null;
};
const gIsAdmin = (g: Group) => gRole(g) === 'owner' || gRole(g) === 'admin';
const findGroup = (id: string) => db.groups.find((g) => g.id === id) || fail(404, 'Không tìm thấy nhóm.');
const countActive = (g: Group) => (db.members[g.id] || []).filter((m) => m.status === 'active').length;
const groupJson = (g: Group): Group => {
  const m = gMembership(g);
  const admin = gIsAdmin(g);
  return {
    ...g,
    membersCount: countActive(g),
    myRole: gRole(g),
    myStatus: m?.status ?? null,
    ...(admin
      ? {
          pendingMembersCount: (db.members[g.id] || []).filter((x) => x.status === 'pending').length,
          pendingPostsCount: db.posts.filter((p) => p.groupId === g.id && p.groupStatus === 'pending').length,
          openReportsCount: db.reports.filter((r) => r.groupId === g.id).length,
        }
      : {}),
  };
};
const groupNotify = (userId: string, g: Group, content: string) => {
  if (userId === db.me.id) return;
  db.notifications.unshift({ id: nextId('n'), userId, actor: db.me, type: 'system', content, targetId: g.id, targetType: 'group', isRead: false, createdAt: iso(0) });
};

route('GET', '/groups', (_m, _b, q) => {
  const mine = q.get('scope') === 'mine';
  const term = (q.get('q') || '').toLowerCase();
  const banned = (g: Group) => gMembership(g)?.status === 'banned';
  const groups = db.groups.filter((g) => (mine ? gRole(g) !== null : gRole(g) === null && !banned(g)) && g.name.toLowerCase().includes(term));
  return { groups: groups.map(groupJson) };
});
route('POST', '/groups', (_m, b) => {
  if (!b.name || String(b.name).trim().length < 2) fail(400, 'Dữ liệu không hợp lệ.');
  const g: Group = {
    id: nextId('g'), name: b.name, description: b.description || '', rules: b.rules || [], privacy: b.privacy || 'public', ownerId: db.me.id,
    postApproval: !!b.postApproval, joinQuestions: b.joinQuestions || [], membersCount: 1, createdAt: iso(0), myRole: 'owner', myStatus: 'active',
  };
  db.groups.unshift(g);
  db.members[g.id] = [{ user: db.me, role: 'owner', status: 'active', joinedAt: iso(0) }];
  return { group: groupJson(g) };
});
route('GET', '/groups/([^/]+)', (m) => ({ group: groupJson(findGroup(m[1])) }));
route('PATCH', '/groups/([^/]+)', (m, b) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  if (b.privacy !== undefined && b.privacy !== g.privacy && gRole(g) !== 'owner') fail(403, 'Chỉ chủ nhóm mới được đổi quyền riêng tư của nhóm.');
  Object.assign(g, b);
  return { group: groupJson(g) };
});
route('DELETE', '/groups/([^/]+)', (m) => {
  const g = findGroup(m[1]);
  if (gRole(g) !== 'owner') fail(403, 'Chỉ chủ nhóm mới có quyền này.');
  db.groups = db.groups.filter((x) => x.id !== g.id);
  db.posts = db.posts.filter((p) => p.groupId !== g.id);
  delete db.members[g.id];
  return { ok: true };
});
route('POST', '/groups/([^/]+)/join', (m, b) => {
  const g = findGroup(m[1]);
  if (gMembership(g)) fail(409, gMembership(g)!.status === 'active' ? 'Bạn đã là thành viên của nhóm này.' : 'Bạn đã gửi yêu cầu tham gia, đang chờ duyệt.');
  // MỌI nhóm (kể cả công khai) đều phải chờ duyệt
  const answers: string[] = b.answers || [];
  if (g.joinQuestions.length && (answers.length !== g.joinQuestions.length || answers.some((a) => !a))) fail(400, 'Vui lòng trả lời tất cả câu hỏi trước khi xin tham gia.');
  db.members[g.id].push({ user: db.me, role: 'member', status: 'pending', joinedAt: iso(0), answers: g.joinQuestions.map((question, i) => ({ question, answer: answers[i] })) });
  return { group: groupJson(g) };
});
route('DELETE', '/groups/([^/]+)/join', (m) => {
  const g = findGroup(m[1]);
  const mem = gMembership(g);
  if (!mem) fail(404, 'Bạn chưa tham gia nhóm này.');
  if (mem!.role === 'owner') fail(400, 'Chủ nhóm không thể rời nhóm. Hãy chuyển quyền chủ nhóm hoặc xoá nhóm.');
  db.members[g.id] = db.members[g.id].filter((x) => x.user.id !== db.me.id);
  db.posts = db.posts.filter((p) => !(p.groupId === g.id && p.author.id === db.me.id && p.groupStatus === 'pending'));
  return { ok: true };
});
route('GET', '/groups/([^/]+)/members', (m, _b, q) => {
  const g = findGroup(m[1]);
  const pending = q.get('status') === 'pending';
  if (pending && !gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  if (!pending && g.privacy === 'private' && gRole(g) === null) fail(403, 'Chỉ thành viên mới xem được danh sách thành viên.');
  const rank = { owner: 0, admin: 1, member: 2 };
  const list = (db.members[g.id] || []).filter((x) => x.status === (pending ? 'pending' : 'active')).sort((a, b) => rank[a.role] - rank[b.role]);
  const limit = Number(q.get('limit') ?? 50);
  const skip = Number(q.get('skip') ?? 0);
  return { members: list.slice(skip, skip + limit).map((x) => ({ ...x, answers: pending ? x.answers : undefined })), hasMore: skip + limit < list.length };
});
route('POST', '/groups/([^/]+)/members/([^/]+)/(approve|reject)', (m) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  const mem = db.members[g.id].find((x) => x.user.id === m[2] && x.status === 'pending');
  if (!mem) fail(404, 'Không có yêu cầu tham gia từ người này.');
  if (m[3] === 'approve') mem!.status = 'active';
  else db.members[g.id] = db.members[g.id].filter((x) => x !== mem);
  groupNotify(m[2], g, m[3] === 'approve' ? `đã chấp nhận yêu cầu tham gia nhóm "${g.name}" của bạn.` : `đã từ chối yêu cầu tham gia nhóm "${g.name}" của bạn.`);
  return { ok: true };
});
route('DELETE', '/groups/([^/]+)/members/([^/]+)', (m) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  const mem = db.members[g.id].find((x) => x.user.id === m[2] && x.status === 'active');
  if (!mem) fail(404, 'Không tìm thấy thành viên này trong nhóm.');
  if (mem!.role === 'owner') fail(403, 'Không thể xoá chủ nhóm.');
  if (mem!.user.id === db.me.id) fail(400, 'Bạn không thể tự xoá mình. Hãy dùng chức năng rời nhóm.');
  if (mem!.role === 'admin' && gRole(g) !== 'owner') fail(403, 'Chỉ chủ nhóm mới xoá được quản trị viên.');
  db.members[g.id] = db.members[g.id].filter((x) => x !== mem);
  groupNotify(m[2], g, `đã xoá bạn khỏi nhóm "${g.name}".`);
  return { ok: true };
});
route('PATCH', '/groups/([^/]+)/members/([^/]+)', (m, b) => {
  const g = findGroup(m[1]);
  if (gRole(g) !== 'owner') fail(403, 'Chỉ chủ nhóm mới có quyền này.');
  const mem = db.members[g.id].find((x) => x.user.id === m[2] && x.status === 'active');
  if (!mem) fail(404, 'Không tìm thấy thành viên này trong nhóm.');
  if (mem!.role === 'owner') fail(400, 'Không thể đổi vai trò của chủ nhóm.');
  mem!.role = b.role;
  groupNotify(m[2], g, b.role === 'admin' ? `đã chỉ định bạn làm quản trị viên nhóm "${g.name}".` : `đã gỡ quyền quản trị viên của bạn trong nhóm "${g.name}".`);
  return { ok: true };
});
route('POST', '/groups/([^/]+)/transfer', (m, b) => {
  const g = findGroup(m[1]);
  if (gRole(g) !== 'owner') fail(403, 'Chỉ chủ nhóm mới có quyền này.');
  const target = db.members[g.id].find((x) => x.user.id === b.userId && x.status === 'active');
  if (!target) fail(404, 'Người này chưa là thành viên của nhóm.');
  target!.role = 'owner';
  gMembership(g)!.role = 'admin';
  g.ownerId = b.userId;
  return { ok: true };
});

route('GET', '/groups/([^/]+)/posts', (m, _b, q) => {
  const g = findGroup(m[1]);
  const pending = q.get('status') === 'pending';
  if (pending) {
    if (gRole(g) === null) fail(403, 'Bạn cần là thành viên của nhóm.');
    return { posts: db.posts.filter((p) => p.groupId === g.id && p.groupStatus === 'pending' && (gIsAdmin(g) || p.author.id === db.me.id)) };
  }
  if (g.privacy === 'private' && gRole(g) === null) fail(403, 'Chỉ thành viên mới xem được bài viết của nhóm.');
  const tag = (q.get('hashtag') || '').replace(/^#/, '').toLowerCase();
  return postPage(db.posts.filter((p) => p.groupId === g.id && p.groupStatus === 'approved' && (!tag || (p.hashtags || []).includes(tag))).sort(pinnedFirst), q);
});
route('POST', '/groups/([^/]+)/posts', (m, b) => {
  const g = findGroup(m[1]);
  if (gRole(g) === null) fail(403, 'Bạn cần là thành viên của nhóm.');
  if (!b.content && !b.images?.length && !b.video && !b.poll) fail(400, 'Bài viết không được để trống.');
  const needs = g.postApproval && gRole(g) === 'member';
  const post: Post = {
    id: nextId('p'), author: db.me, content: b.content, images: b.images?.length ? b.images : undefined, video: b.video, privacy: 'only_me', feeling: b.feeling, location: b.location, topics: b.topics,
    poll: b.poll ? fakePoll(b.poll) : undefined, announcement: b.announcement || undefined, createdAt: iso(0), reactions: [], commentsCount: 0, sharesCount: 0, isSaved: false, pinned: false, groupId: g.id, groupName: g.name, groupStatus: needs ? 'pending' : 'approved',
  };
  db.posts.unshift(post);
  return { post };
});
route('POST', '/groups/([^/]+)/posts/([^/]+)/(approve|reject)', (m) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  const post = db.posts.find((p) => p.id === m[2] && p.groupId === g.id && p.groupStatus === 'pending');
  if (!post) fail(404, 'Không tìm thấy bài viết đang chờ duyệt.');
  if (m[3] === 'approve') {
    post!.groupStatus = 'approved';
    return { post };
  }
  db.posts = db.posts.filter((p) => p !== post);
  return { ok: true };
});
route('DELETE', '/groups/([^/]+)/posts/([^/]+)', (m) => {
  const g = findGroup(m[1]);
  const post = db.posts.find((p) => p.id === m[2] && p.groupId === g.id);
  if (!post) fail(404, 'Không tìm thấy bài viết.');
  if (post!.author.id !== db.me.id && !gIsAdmin(g)) fail(403, 'Bạn không có quyền xoá bài viết này.');
  db.posts = db.posts.filter((p) => p !== post);
  db.reports = db.reports.filter((r) => r.postId !== post!.id);
  return { ok: true };
});
route('POST', '/groups/([^/]+)/posts/([^/]+)/report', (m, b) => {
  const g = findGroup(m[1]);
  if (gRole(g) === null) fail(403, 'Bạn cần là thành viên của nhóm.');
  const post = db.posts.find((p) => p.id === m[2] && p.groupId === g.id && p.groupStatus === 'approved');
  if (!post) fail(404, 'Không tìm thấy bài viết.');
  if (post!.author.id === db.me.id) fail(400, 'Bạn không thể báo cáo bài viết của chính mình.');
  if (db.reports.some((r) => r.postId === post!.id && r.reporterId === db.me.id)) fail(409, 'Đã có lỗi xảy ra.');
  db.reports.push({ id: nextId('rp'), groupId: g.id, postId: post!.id, reporterId: db.me.id, reason: b.reason || '' });
  return { ok: true };
});
route('GET', '/groups/([^/]+)/reports', (m) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  return {
    reports: db.reports
      .filter((r) => r.groupId === g.id)
      .map((r) => ({ id: r.id, reporter: byId(r.reporterId)!, reason: r.reason, createdAt: iso(1), post: db.posts.find((p) => p.id === r.postId)! })),
  };
});
route('POST', '/groups/([^/]+)/reports/([^/]+)/resolve', (m, b) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  const report = db.reports.find((r) => r.id === m[2] && r.groupId === g.id);
  if (!report) fail(404, 'Không tìm thấy báo cáo.');
  if (b.action === 'remove') {
    db.posts = db.posts.filter((p) => p.id !== report!.postId);
    db.reports = db.reports.filter((r) => r.postId !== report!.postId);
  } else db.reports = db.reports.filter((r) => r !== report);
  return { ok: true };
});

// ---------- Trang (fanpage) ----------
// Mô phỏng luật của server: chủ trang > quản trị viên > biên tập viên > kiểm duyệt viên > người xem.
// Quản trị viên sửa trang; biên tập viên trở lên đăng / hẹn giờ bài, tạo sự kiện; cả đội xem thống kê. Theo dõi không trùng.
const pgAdminIds = (pg: Page) => [pg.ownerId, ...(db.pageAdmins[pg.id] || [])];
const pgRoleOf = (pg: Page, userId: string): PageRole | null => {
  if (pg.ownerId === userId) return 'owner';
  if ((db.pageAdmins[pg.id] || []).includes(userId)) return 'admin';
  return db.pageRoles[pg.id]?.[userId] ?? null;
};
const pgRole = (pg: Page) => pgRoleOf(pg, db.me.id);
const pgTeam = (pg: Page) => {
  const ids = [...pgAdminIds(pg), ...Object.keys(db.pageRoles[pg.id] || {})];
  return ids.map((id) => ({ user: byId(id)!, role: pgRoleOf(pg, id)! })).filter((member) => member.user);
};
const findPage = (id: string) => db.pages.find((p) => p.id === id) || fail(404, 'Không tìm thấy trang.');
const pageJson = (pg: Page): Page => {
  const role = pgRole(pg);
  const isAdmin = role === 'owner' || role === 'admin';
  return {
    ...pg,
    myRole: role,
    isFollowing: db.pageFollows.includes(pg.id),
    admins: isAdmin ? pgAdminIds(pg).map((id) => byId(id)!).filter(Boolean) : undefined,
    team: role ? pgTeam(pg) : undefined,
  };
};
const requirePageAdmin = (pg: Page) => {
  const role = pgRole(pg);
  if (role !== 'owner' && role !== 'admin') fail(403, 'Chỉ quản trị viên của trang mới có quyền này.');
};
const requirePageEditor = (pg: Page) => {
  const role = pgRole(pg);
  if (!role || role === 'moderator') fail(403, 'Chỉ quản trị viên hoặc biên tập viên của trang mới có quyền này.');
};
const requirePageTeam = (pg: Page) => pgRole(pg) || fail(403, 'Chỉ người quản lý trang mới có quyền này.');

route('GET', '/pages', (_m, _b, q) => {
  const scope = q.get('scope');
  const term = (q.get('q') || '').toLowerCase();
  const pages = db.pages.filter((p) => p.name.toLowerCase().includes(term)).filter((p) => (scope === 'mine' ? pgRole(p) : scope === 'following' ? db.pageFollows.includes(p.id) : !pgRole(p) && !db.pageFollows.includes(p.id)));
  return { pages: pages.map(pageJson) };
});
route('POST', '/pages', (_m, b) => {
  if (!b.name || String(b.name).trim().length < 2) fail(400, 'Dữ liệu không hợp lệ.');
  const pg: Page = { id: nextId('pg'), name: b.name, category: b.category || 'other', description: b.description || '', website: b.website, address: b.address, topics: b.topics ?? [], ownerId: db.me.id, followersCount: 0, createdAt: iso(0), myRole: 'owner', isFollowing: false };
  db.pages.unshift(pg);
  return { page: pageJson(pg) };
});
route('GET', '/pages/([^/]+)', (m) => ({ page: pageJson(findPage(m[1])) }));
route('PATCH', '/pages/([^/]+)', (m, b) => {
  const pg = findPage(m[1]);
  requirePageAdmin(pg);
  Object.assign(pg, b);
  return { page: pageJson(pg) };
});
route('DELETE', '/pages/([^/]+)', (m) => {
  const pg = findPage(m[1]);
  if (pgRole(pg) !== 'owner') fail(403, 'Chỉ chủ trang mới có quyền này.');
  db.pages = db.pages.filter((p) => p !== pg);
  db.posts = db.posts.filter((p) => p.pageId !== pg.id);
  return { ok: true };
});
route('POST', '/pages/([^/]+)/follow', (m) => {
  const pg = findPage(m[1]);
  if (!db.pageFollows.includes(pg.id)) {
    db.pageFollows.push(pg.id);
    pg.followersCount += 1;
  }
  return { page: pageJson(pg) };
});
route('DELETE', '/pages/([^/]+)/follow', (m) => {
  const pg = findPage(m[1]);
  if (db.pageFollows.includes(pg.id)) {
    db.pageFollows = db.pageFollows.filter((id) => id !== pg.id);
    pg.followersCount = Math.max(0, pg.followersCount - 1);
  }
  return { page: pageJson(pg) };
});
route('GET', '/pages/([^/]+)/followers', (m, _b, q) => {
  requirePageAdmin(findPage(m[1]));
  const limit = Number(q.get('limit') ?? 50);
  const skip = Number(q.get('skip') ?? 0);
  return { users: db.pageFollowers.slice(skip, skip + limit), hasMore: skip + limit < db.pageFollowers.length };
});
/** Gỡ một người khỏi mọi vai trò (trừ chủ trang). */
const pullPageRole = (pg: Page, userId: string) => {
  db.pageAdmins[pg.id] = (db.pageAdmins[pg.id] || []).filter((id) => id !== userId);
  if (db.pageRoles[pg.id]) delete db.pageRoles[pg.id][userId];
};
route('POST', '/pages/([^/]+)/admins', (m, b) => {
  const pg = findPage(m[1]);
  if (pgRole(pg) !== 'owner') fail(403, 'Chỉ chủ trang mới có quyền này.');
  const role = b.role ?? 'admin';
  if (pgRoleOf(pg, b.userId) === role) fail(409, 'Người này đã có vai trò này.');
  pullPageRole(pg, b.userId);
  if (role === 'admin') (db.pageAdmins[pg.id] ||= []).push(b.userId);
  else (db.pageRoles[pg.id] ||= {})[b.userId] = role;
  return { page: pageJson(pg) };
});
route('DELETE', '/pages/([^/]+)/admins/([^/]+)', (m) => {
  const pg = findPage(m[1]);
  if (pgRole(pg) !== 'owner' && m[2] !== db.me.id) fail(403, 'Chỉ chủ trang mới gỡ được vai trò của người khác.');
  pullPageRole(pg, m[2]);
  return { page: pageJson(pg) };
});

// Bài hẹn giờ (biên tập viên trở lên)
const scheduledOf = (pageId: string) => (db.scheduled[pageId] ??= []);
route('GET', '/pages/([^/]+)/scheduled', (m) => {
  const pg = findPage(m[1]);
  requirePageEditor(pg);
  return { posts: scheduledOf(pg.id) };
});
route('POST', '/pages/([^/]+)/scheduled', (m, b) => {
  const pg = findPage(m[1]);
  requirePageEditor(pg);
  if (new Date(b.publishAt).getTime() - Date.now() < 5 * 60_000) fail(400, 'Hãy hẹn giờ đăng sau ít nhất 5 phút nữa.');
  const post: ScheduledPost = { id: nextId('sp'), content: b.content, images: [], hasPoll: false, publishAt: b.publishAt, author: db.me, createdAt: iso(0) };
  scheduledOf(pg.id).push(post);
  return { post };
});
route('DELETE', '/pages/([^/]+)/scheduled/([^/]+)', (m) => {
  const pg = findPage(m[1]);
  requirePageEditor(pg);
  db.scheduled[pg.id] = scheduledOf(pg.id).filter((post) => post.id !== m[2]);
  return { ok: true };
});
route('POST', '/pages/([^/]+)/scheduled/([^/]+)/publish', (m) => {
  const pg = findPage(m[1]);
  requirePageEditor(pg);
  const scheduled = scheduledOf(pg.id).find((post) => post.id === m[2]) || fail(404, 'Không tìm thấy bài hẹn giờ.');
  db.scheduled[pg.id] = scheduledOf(pg.id).filter((post) => post !== scheduled);
  const post: Post = { id: nextId('p'), author: db.me, content: scheduled.content, privacy: 'public', createdAt: iso(0), reactions: [], commentsCount: 0, sharesCount: 0, pageId: pg.id, pageName: pg.name, pageAvatar: pg.avatar };
  db.posts.unshift(post);
  return { post };
});

// Nhắn tin cho trang (người ngoài đội quản lý) và mời bạn bè theo dõi trang
route('POST', '/pages/([^/]+)/message', (m) => {
  const pg = findPage(m[1]);
  if (pgRole(pg)) fail(400, 'Bạn đang quản lý trang này nên không thể tự nhắn tin cho trang.');
  let conv = db.conversations.find((c) => c.page?.id === pg.id && c.customerId === db.me.id);
  if (!conv) {
    const participants = [db.me, ...pgTeam(pg).map((member) => member.user)];
    conv = { id: nextId('cv'), isGroup: true, name: pg.name, page: { id: pg.id, name: pg.name, avatar: pg.avatar }, customerId: db.me.id, participants, nicknames: {}, unreadCount: 0, updatedAt: iso(0) };
    db.conversations.unshift(conv);
  }
  return { conversation: conv };
});
route('POST', '/pages/([^/]+)/invites', (m, b) => {
  const pg = findPage(m[1]);
  if (!pgRole(pg) && !db.pageFollows.includes(pg.id)) fail(403, 'Hãy theo dõi trang trước khi mời bạn bè.');
  const fresh = (b.userIds as string[]).filter((id) => !db.pageInvites.some((x) => x.pageId === pg.id && x.userId === id));
  db.pageInvites.push(...fresh.map((userId) => ({ pageId: pg.id, userId })));
  return { invitedCount: fresh.length };
});
route('GET', '/pages/([^/]+)/posts', (m, _b, q) => postPage(db.posts.filter((p) => p.pageId === findPage(m[1]).id).sort(pinnedFirst), q));
route('POST', '/pages/([^/]+)/posts', (m, b) => {
  const pg = findPage(m[1]);
  requirePageEditor(pg);
  if (!b.content && !b.images?.length && !b.video && !b.poll) fail(400, 'Bài viết không được để trống.');
  const post: Post = { id: nextId('p'), author: db.me, content: b.content, images: b.images?.length ? b.images : undefined, video: b.video, poll: b.poll ? fakePoll(b.poll) : undefined, feeling: b.feeling, location: b.location, topics: b.topics, privacy: 'public', createdAt: iso(0), reactions: [], commentsCount: 0, sharesCount: 0, pageId: pg.id, pageName: pg.name, pageAvatar: pg.avatar };
  db.posts.unshift(post);
  return { post };
});
route('DELETE', '/pages/([^/]+)/posts/([^/]+)', (m) => {
  const pg = findPage(m[1]);
  requirePageEditor(pg);
  const post = db.posts.find((p) => p.id === m[2] && p.pageId === pg.id) || fail(404, 'Không tìm thấy bài viết.');
  db.posts = db.posts.filter((p) => p !== post);
  return { ok: true };
});

// ---------- Reels ----------
const reelsVisible = () => db.posts.filter((p) => p.kind === 'reel' && !db.blocked.includes(p.author.id) && !db.hidden.includes(p.id) && (p.privacy !== 'friends' || p.author.id === db.me.id || isFriend(p.author.id)));
route('GET', '/reels', (_m, _b, q) => {
  const skip = Number(q.get('skip')) || 0;
  const limit = Number(q.get('limit')) || 10;
  return { reels: reelsVisible().slice(skip, skip + limit) };
});
route('GET', '/reels/([^/]+)', (m) => ({ reel: reelsVisible().find((p) => p.id === m[1]) || fail(404, 'Không tìm thấy reel.') }));
route('POST', '/reels', (_m, b) => {
  if (!b.video) fail(400, 'Dữ liệu không hợp lệ.');
  const reel: Post = { id: nextId('r'), author: db.me, content: b.caption || '', video: b.video, privacy: b.privacy || 'public', createdAt: iso(0), reactions: [], commentsCount: 0, sharesCount: 0, kind: 'reel', viewsCount: 0 };
  db.posts.unshift(reel);
  return { reel };
});
route('POST', '/reels/([^/]+)/view', (m) => {
  const reel = reelsVisible().find((p) => p.id === m[1]) || fail(404, 'Không tìm thấy reel.');
  reel.viewsCount = (reel.viewsCount || 0) + 1;
  return { viewsCount: reel.viewsCount };
});

// ---------- Tìm kiếm tổng hợp ----------
// Bản rút gọn của server: lọc theo từ khoá và quyền xem; lý do "Bạn bè" / "Nhóm của bạn" / "Đang theo dõi" để kiểm tra giao diện.
route('GET', '/search', (_m, _b, q) => {
  const term = (q.get('q') || '').trim().toLowerCase();
  const type = q.get('type') || 'all';
  const limit = type === 'all' ? 5 : Number(q.get('limit')) || 20;
  const skip = Number(q.get('skip')) || 0;
  const page = <T>(list: T[]) => list.slice(skip, skip + limit);
  const want = (t: string) => type === 'all' || type === t;
  if (!term) return { query: '', people: [], groups: [], pages: [], posts: [], videos: [], events: [] };
  const people = want('people')
    ? page(db.users.filter((u) => u.id !== db.me.id && !db.blocked.includes(u.id) && `${u.name} ${u.username}`.toLowerCase().includes(term))
        .sort((a, b) => Number(isFriend(b.id)) - Number(isFriend(a.id))))
        .map((user) => ({ user, reasons: isFriend(user.id) ? ['Bạn bè'] : db.following.includes(user.id) ? ['Đang theo dõi'] : [] }))
    : [];
  const groups = want('groups')
    ? page(db.groups.filter((g) => g.name.toLowerCase().includes(term))).map((g) => ({ group: groupJson(g), reasons: gRole(g) ? ['Nhóm của bạn'] : [] }))
    : [];
  const pages = want('pages')
    ? page(db.pages.filter((p) => p.name.toLowerCase().includes(term))).map((p) => ({ page: pageJson(p), reasons: pgRole(p) ? ['Bạn quản trị'] : db.pageFollows.includes(p.id) ? ['Đang theo dõi'] : [] }))
    : [];
  // Bài viết: lọc quyền xem như server + bộ lọc (recent, from=me|friends, year, location; seen không mô phỏng)
  const visiblePosts = db.posts
    .filter((p) => !db.blocked.includes(p.author.id) && p.content.toLowerCase().includes(term) && (p.groupId ? p.groupStatus === 'approved' && gRole(findGroup(p.groupId)) !== null : p.privacy !== 'friends' || isFriend(p.author.id) || p.author.id === db.me.id))
    .filter((p) => q.get('from') !== 'me' || p.author.id === db.me.id)
    .filter((p) => q.get('from') !== 'friends' || isFriend(p.author.id))
    .filter((p) => !q.get('year') || new Date(p.createdAt).getFullYear() === Number(q.get('year')))
    .filter((p) => !q.get('location') || (p.location || '').includes(q.get('location')!));
  if (q.get('recent') === '1') visiblePosts.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const asResult = (post: Post) => ({ post, reasons: isFriend(post.author.id) ? ['Bạn bè'] : [] });
  const posts = want('posts') ? page(visiblePosts).map(asResult) : [];
  const videos = type === 'videos' ? page(visiblePosts.filter((p) => p.video || p.kind === 'reel')).map(asResult) : [];
  // Sự kiện: của mọi nhóm / trang trong db.events (khoá là id nhóm hoặc id trang)
  const ownerOf = (ownerId: string) => {
    const group = db.groups.find((g) => g.id === ownerId);
    if (group) return { type: 'group' as const, id: group.id, name: group.name };
    const pg = findPage(ownerId);
    return { type: 'page' as const, id: pg.id, name: pg.name };
  };
  const allEvents = Object.entries(db.events).flatMap(([ownerId, list]) => list.map((event) => ({ event, owner: ownerOf(ownerId), reasons: [] as string[] })));
  const events = want('events') ? page(allEvents.filter((r) => r.event.title.toLowerCase().includes(term))) : [];
  return { query: term, people, groups, pages, posts, videos, events };
});

// ---------- Thông báo ----------
route('GET', '/notifications', (_m, _b, q) => {
  const skip = Number(q.get('skip')) || 0;
  const limit = Number(q.get('limit')) || 30;
  return { notifications: db.notifications.slice(skip, skip + limit) };
});
route('PATCH', '/notifications/read-all', () => {
  db.notifications.forEach((n) => (n.isRead = true));
  return { ok: true };
});
route('PATCH', '/notifications/([^/]+)/read', (m) => {
  const n = db.notifications.find((x) => x.id === m[1]);
  if (n) n.isRead = true;
  return { ok: true };
});

registerAdminRoutes(route, () => db, fail);


// ---------- Cộng đồng đa dạng: gợi ý, xu hướng, tín hiệu, bình chọn, ghim, đánh giá ----------
/** Đặt route ở ĐẦU danh sách (các đường dẫn cố định như /groups/suggested phải thắng '/groups/:id'). */
const routeFirst = (method: string, pattern: string, handler: Handler) => routes.unshift([method, new RegExp(`^${pattern}$`), handler]);

// ---------- Nhóm: lời mời, cấm, ảnh, hashtag, thống kê, chat chung ----------
routeFirst('GET', '/groups/invites', () => ({
  invites: db.groups
    .filter((g) => gMembership(g)?.status === 'invited')
    .map((g) => ({ group: groupJson(g), invitedBy: gMembership(g)!.invitedBy, invitedAt: gMembership(g)!.joinedAt })),
}));
route('POST', '/groups/([^/]+)/invites', (m, b) => {
  const g = findGroup(m[1]);
  if (gRole(g) === null) fail(403, 'Bạn cần là thành viên của nhóm.');
  const ids: string[] = b.userIds || [];
  if (ids.some((id) => !db.friends.includes(id))) fail(400, 'Chỉ mời được bạn bè của bạn.');
  const fresh = ids.filter((id) => !gMembership(g, id));
  for (const id of fresh) db.members[g.id].push({ user: byId(id)!, role: 'member', status: 'invited', invitedBy: db.me, joinedAt: iso(0) });
  return { invitedCount: fresh.length };
});
route('POST', '/groups/([^/]+)/invites/accept', (m) => {
  const g = findGroup(m[1]);
  const mem = gMembership(g);
  if (mem?.status !== 'invited') fail(404, 'Bạn không có lời mời vào nhóm này.');
  mem!.status = 'active';
  return { group: groupJson(g) };
});
route('DELETE', '/groups/([^/]+)/invites', (m) => {
  const g = findGroup(m[1]);
  if (gMembership(g)?.status !== 'invited') fail(404, 'Bạn không có lời mời vào nhóm này.');
  db.members[g.id] = db.members[g.id].filter((x) => x.user.id !== db.me.id);
  return { ok: true };
});
route('POST', '/groups/([^/]+)/bans/([^/]+)', (m) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  const mem = gMembership(g, m[2]);
  if (mem?.status === 'banned') fail(409, 'Người này đã bị cấm khỏi nhóm.');
  if (mem && mem.status === 'active' && mem.role !== 'member') fail(403, 'Không thể cấm chủ nhóm hoặc quản trị viên.');
  db.members[g.id] = db.members[g.id].filter((x) => x.user.id !== m[2]);
  db.members[g.id].push({ user: byId(m[2])!, role: 'member', status: 'banned', joinedAt: iso(0) });
  return { ok: true };
});
route('GET', '/groups/([^/]+)/bans', (m) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  return { users: db.members[g.id].filter((x) => x.status === 'banned').map((x) => x.user) };
});
route('DELETE', '/groups/([^/]+)/bans/([^/]+)', (m) => {
  const g = findGroup(m[1]);
  if (!gMembership(g, m[2]) || gMembership(g, m[2])!.status !== 'banned') fail(404, 'Người này không bị cấm.');
  db.members[g.id] = db.members[g.id].filter((x) => x.user.id !== m[2]);
  return { ok: true };
});
const groupApproved = (g: Group) => db.posts.filter((p) => p.groupId === g.id && p.groupStatus === 'approved');
route('GET', '/groups/([^/]+)/photos', (m) => {
  const g = findGroup(m[1]);
  if (g.privacy === 'private' && gRole(g) === null) fail(403, 'Chỉ thành viên mới xem được ảnh của nhóm.');
  return { photos: groupApproved(g).flatMap((p) => (p.images || []).map((url) => ({ url, postId: p.id }))) };
});
route('GET', '/groups/([^/]+)/hashtags', (m) => {
  const g = findGroup(m[1]);
  if (g.privacy === 'private' && gRole(g) === null) return { hashtags: [] };
  const counts = new Map<string, number>();
  for (const p of groupApproved(g)) for (const tag of p.hashtags || []) counts.set(tag, (counts.get(tag) ?? 0) + 1);
  return { hashtags: [...counts].map(([tag, count]) => ({ tag, count })).sort((a, b) => b.count - a.count) };
});
route('GET', '/groups/([^/]+)/stats', (m) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  const days = (counts: number[]) => counts.map((count, i) => ({ day: `2026-12-${String(13 + i).padStart(2, '0')}`, count }));
  const zeros = Array.from({ length: 14 }, () => 0);
  return {
    days: 14,
    totals: { members: countActive(g), newMembers: 2, posts: 5, comments: 0 },
    newMembersByDay: days([...zeros.slice(0, 12), 1, 1]),
    postsByDay: days([0, 1, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0, 1]),
    commentsByDay: days(zeros),
    topContributors: [{ user: byId('f1')!, posts: 3 }],
  };
});
route('POST', '/groups/([^/]+)/chat', (m) => {
  const g = findGroup(m[1]);
  if (gRole(g) === null) fail(403, 'Bạn cần là thành viên của nhóm.');
  let conv = db.conversations.find((c) => c.groupId === g.id);
  if (!conv) {
    const participants = db.members[g.id].filter((x) => x.status === 'active').map((x) => x.user);
    conv = { id: nextId('cv'), isGroup: true, name: g.name, groupId: g.id, participants, nicknames: {}, unreadCount: 0, updatedAt: iso(0) };
    db.conversations.unshift(conv);
  }
  return { conversation: conv };
});

route('POST', '/signals', () => ({ ok: true }));
route('GET', '/trending', () => db.trending);
routeFirst('GET', '/groups/suggested', () => ({ groups: db.groups.filter((g) => !gMembership(g)).map((g, i) => ({ ...groupJson(g), reasons: i === 0 ? ['Cùng quan tâm: Du lịch'] : ['2 bạn bè đã tham gia'] })) }));
routeFirst('GET', '/pages/suggested', () => ({ pages: db.pages.filter((p) => !pgRole(p) && !db.pageFollows.includes(p.id)).map((p) => ({ ...pageJson(p), reasons: ['Cùng quan tâm: Công nghệ'] })) }));

route('POST', '/posts/([^/]+)/vote', (m, b) => {
  const post = findPost(m[1]);
  const poll = post.poll || fail(404, 'Không tìm thấy thăm dò ý kiến.');
  if (poll!.endsAt && new Date(poll!.endsAt) < new Date()) fail(400, 'Thăm dò ý kiến đã kết thúc.');
  const picks: number[] = [...new Set<number>(b.options)];
  if (!poll!.multiple && picks.length > 1) fail(400, 'Thăm dò này chỉ được chọn một lựa chọn.');
  poll!.options.forEach((o, i) => {
    o.votes += Number(picks.includes(i)) - Number(poll!.myVotes.includes(i));
  });
  poll!.myVotes = picks;
  poll!.totalVoters = Math.max(...poll!.options.map((o) => o.votes), poll!.myVotes.length ? 1 : 0);
  return { post: withSaved(post) };
});
route('POST', '/groups/([^/]+)/posts/([^/]+)/pin', (m) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  const post = findPost(m[2]);
  post.pinned = !post.pinned;
  return { post };
});
route('POST', '/pages/([^/]+)/posts/([^/]+)/pin', (m) => {
  requirePageAdmin(findPage(m[1]));
  const post = findPost(m[2]);
  post.pinned = !post.pinned;
  return { post };
});

const reviewSummary = (pageId: string) => {
  const list = db.reviews[pageId] ?? [];
  const page = findPage(pageId);
  page.ratingCount = list.length;
  page.ratingAvg = list.length ? Math.round((list.reduce((sum, r) => sum + r.rating, 0) / list.length) * 10) / 10 : 0;
  return { avg: page.ratingAvg, count: list.length, histogram: [1, 2, 3, 4, 5].map((star) => list.filter((r) => r.rating === star).length) };
};
route('GET', '/pages/([^/]+)/reviews', (m, _b, q) => {
  findPage(m[1]);
  const list = db.reviews[m[1]] ?? [];
  const skip = Number(q.get('skip')) || 0;
  return { reviews: list.slice(skip, skip + (Number(q.get('limit')) || 20)), mine: list.find((r) => r.mine) ?? null, summary: reviewSummary(m[1]) };
});
route('POST', '/pages/([^/]+)/reviews', (m, b) => {
  const pg = findPage(m[1]);
  if (pgRole(pg)) fail(403, 'Quản trị viên không thể tự đánh giá trang của mình.');
  const list = (db.reviews[pg.id] ??= []);
  const existing = list.find((r) => r.mine);
  if (existing) Object.assign(existing, { rating: b.rating, text: b.text ?? '', updatedAt: iso(0) });
  else list.unshift({ id: nextId('rv'), user: db.me, rating: b.rating, text: b.text ?? '', createdAt: iso(0), updatedAt: iso(0), mine: true });
  return { review: list.find((r) => r.mine), summary: reviewSummary(pg.id) };
});
route('DELETE', '/pages/([^/]+)/reviews', (m) => {
  db.reviews[m[1]] = (db.reviews[m[1]] ?? []).filter((r) => !r.mine);
  return { ok: true, summary: reviewSummary(m[1]) };
});

// Sự kiện nhóm: sắp diễn ra / đã qua, RSVP một lựa chọn mỗi người, chỉ quản trị viên tạo; thống kê trang cho quản trị viên.
const eventsOf = (groupId: string) => (db.events[groupId] ??= []);
route('GET', '/groups/([^/]+)/events', (m, _b, q) => {
  const past = q.get('scope') === 'past';
  return { events: eventsOf(findGroup(m[1]).id).filter((e) => e.ended === past) };
});
route('POST', '/groups/([^/]+)/events', (m, b) => {
  const g = findGroup(m[1]);
  if (!gIsAdmin(g)) fail(403, 'Chỉ quản trị viên nhóm mới có quyền này.');
  const event: GroupEvent = { id: nextId('ev'), groupId: g.id, title: b.title, description: b.description ?? '', location: b.location ?? '', startsAt: b.startsAt, endsAt: b.endsAt, creator: db.me, goingCount: 0, interestedCount: 0, myStatus: null, ended: false };
  eventsOf(g.id).push(event);
  return { event };
});
route('POST', '/groups/([^/]+)/events/([^/]+)/rsvp', (m, b) => {
  const event = eventsOf(m[1]).find((e) => e.id === m[2]) || fail(404, 'Không tìm thấy sự kiện.');
  const count = (s: GroupEvent['myStatus'], d: number) => void (s === 'going' ? (event.goingCount += d) : s === 'interested' ? (event.interestedCount += d) : 0);
  count(event.myStatus, -1);
  event.myStatus = b.status === 'none' ? null : b.status;
  count(event.myStatus, 1);
  return { event };
});
route('DELETE', '/groups/([^/]+)/events/([^/]+)', (m) => {
  db.events[m[1]] = eventsOf(m[1]).filter((e) => e.id !== m[2]);
  return { ok: true };
});
route('GET', '/pages/([^/]+)/insights', (m) => {
  requirePageTeam(findPage(m[1]));
  return db.insights;
});

// Sự kiện của trang: ai cũng xem và bấm được; biên tập viên trở lên tạo / xoá
route('GET', '/pages/([^/]+)/events', (m, _b, q) => {
  const past = q.get('scope') === 'past';
  return { events: eventsOf(findPage(m[1]).id).filter((e) => e.ended === past) };
});
route('POST', '/pages/([^/]+)/events', (m, b) => {
  const pg = findPage(m[1]);
  requirePageEditor(pg);
  const event: GroupEvent = { id: nextId('ev'), pageId: pg.id, title: b.title, description: b.description ?? '', location: b.location ?? '', startsAt: b.startsAt, endsAt: b.endsAt, creator: db.me, goingCount: 0, interestedCount: 0, myStatus: null, ended: false };
  eventsOf(pg.id).push(event);
  return { event };
});
route('POST', '/pages/([^/]+)/events/([^/]+)/rsvp', (m, b) => {
  const event = eventsOf(m[1]).find((e) => e.id === m[2]) || fail(404, 'Không tìm thấy sự kiện.');
  event.myStatus = b.status === 'none' ? null : b.status;
  return { event };
});
route('DELETE', '/pages/([^/]+)/events/([^/]+)', (m) => {
  requirePageEditor(findPage(m[1]));
  db.events[m[1]] = eventsOf(m[1]).filter((e) => e.id !== m[2]);
  return { ok: true };
});

/** Xử lý một request giả. `db.failNext.add("POST /posts")` làm request kế tiếp tới route đó trả lỗi 500. */
export async function handle(method: string, fullPath: string, body?: unknown) {
  calls.push({ method, path: fullPath, body });
  const key = `${method} ${fullPath.split('?')[0]}`;
  if (db.failNext.has(key)) {
    db.failNext.delete(key);
    throw new ApiError(500, 'Lỗi máy chủ giả lập');
  }
  const [path, qs = ''] = fullPath.split('?');
  for (const [m, regex, handler] of routes) {
    if (m !== method) continue;
    const match = path.match(regex);
    if (match) return JSON.parse(JSON.stringify(handler(match, body ?? {}, new URLSearchParams(qs))));
  }
  throw new ApiError(404, `Route giả chưa có: ${method} ${path}`);
}

// ---------- Module thay thế ----------
let token: string | null = null;
export const apiModule = {
  ApiError,
  SESSION_ENDED_EVENT: 'auth:session-ended',
  getToken: () => token,
  setToken: (t: string | null) => void (token = t),
  api: {
    get: (p: string) => handle('GET', p),
    post: (p: string, b?: unknown) => handle('POST', p, b),
    patch: (p: string, b?: unknown) => handle('PATCH', p, b),
    delete: (p: string) => handle('DELETE', p),
  },
  uploadFile: async (file: File) => {
    // db.failNext.add('POST /upload') → lần tải tệp kế tiếp bị lỗi
    if (db.failNext.delete('POST /upload')) throw new ApiError(500, 'Tải tệp lỗi giả lập');
    return { url: `/uploads/${file.name}`, name: file.name, size: file.size };
  },
};

const listeners = new Map<string, Set<(payload: unknown) => void>>();
export const fakeSocket = {
  on: (event: string, fn: (payload: unknown) => void) => void (listeners.get(event) ?? listeners.set(event, new Set()).get(event)!).add(fn),
  off: (event: string, fn: (payload: unknown) => void) => void listeners.get(event)?.delete(fn),
  auth: {} as unknown,
  emit: (event: string, payload?: unknown) => void emitted.push({ event, payload }),
};
/** Số lần giao diện kết nối lại socket (vd sau khi đổi mật khẩu). */
export const socketStats = { reconnects: 0 };
export const socketModule = { getSocket: () => fakeSocket, disconnectSocket: () => {}, reconnectSocket: () => void socketStats.reconnects++ };
/** Giả lập server đẩy sự kiện realtime tới trình duyệt. Nhớ bọc trong act(). */
export const serverEmit = (event: string, payload: unknown) => listeners.get(event)?.forEach((fn) => fn(payload));
export const setLoggedIn = (loggedIn = true) => void (token = loggedIn ? 'token-u1' : null);
