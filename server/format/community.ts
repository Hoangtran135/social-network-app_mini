import { Doc, getId } from './common';
import { userToJson } from './users';
import { postToJson } from './posts';
import { pageRoleOf } from '../rules/pageRules';

// Nhóm và Trang → JSON.

/** Số liệu chỉ quản trị viên nhóm mới thấy. */
interface GroupAdminCounts {
  pendingMembersCount?: number;
  pendingPostsCount?: number;
  openReportsCount?: number;
}

/** Nhóm giao lưu + vai trò / trạng thái của người xem (membership). extra: số liệu chỉ dành cho quản trị viên. */
export function groupToJson(g: Doc, membership?: Doc | null, extra: GroupAdminCounts = {}) {
  const active = membership?.status === 'active';
  return {
    id: getId(g),
    name: g.name,
    description: g.description || '',
    rules: g.rules,
    privacy: g.privacy,
    avatar: g.avatar,
    cover: g.cover,
    ownerId: getId(g.owner),
    postApproval: !!g.postApproval,
    joinQuestions: g.joinQuestions,
    topics: g.topics || [],
    membersCount: g.membersCount,
    createdAt: g.createdAt,
    myRole: active ? membership.role : null,
    myStatus: membership?.status ?? null,
    ...extra,
  };
}

/** Một thành viên nhóm. Câu trả lời xin vào nhóm chỉ trả cho quản trị viên (withAnswers). */
export function memberToJson(m: Doc, withAnswers = false) {
  return {
    user: userToJson(m.user),
    role: m.role,
    status: m.status,
    answers: withAnswers ? m.answers.map((a: Doc) => ({ question: a.question, answer: a.answer })) : undefined,
    joinedAt: m.createdAt,
  };
}

/** Báo cáo bài viết trong nhóm (kèm bài bị báo cáo). */
export function reportToJson(r: Doc) {
  return {
    id: getId(r),
    reporter: userToJson(r.reporter),
    reason: r.reason || '',
    createdAt: r.createdAt,
    post: postToJson(r.post),
  };
}

/** Đội quản lý trang kèm vai trò của từng người (chỉ lấy người đã populate). */
function teamToJson(pg: Doc) {
  const rows = [
    { user: pg.owner, role: 'owner' },
    ...(pg.admins || []).map((user: Doc) => ({ user, role: 'admin' })),
    ...(pg.editors || []).map((user: Doc) => ({ user, role: 'editor' })),
    ...(pg.moderators || []).map((user: Doc) => ({ user, role: 'moderator' })),
  ];
  return rows.filter((row) => row.user?.name).map((row) => ({ user: userToJson(row.user), role: row.role }));
}

/**
 * Trang (fanpage) + quan hệ của người xem với trang (myRole: owner / admin / editor / moderator / null, isFollowing).
 * Người trong đội quản lý thấy thêm cả đội (team); quản trị viên thấy admins (chủ trang + quản trị viên).
 */
export function pageToJson(pg: Doc, viewerId: string, isFollowing = false) {
  const ownerId = getId(pg.owner);
  const myRole = pageRoleOf(pg, viewerId);
  const isAdmin = myRole === 'owner' || myRole === 'admin';
  return {
    id: getId(pg),
    name: pg.name,
    category: pg.category,
    description: pg.description || '',
    website: pg.website,
    address: pg.address,
    avatar: pg.avatar,
    cover: pg.cover,
    ownerId,
    followersCount: pg.followersCount || 0,
    topics: pg.topics || [],
    phone: pg.phone,
    email: pg.email,
    hours: pg.hours,
    cta: pg.cta?.url ? { label: pg.cta.label, url: pg.cta.url } : undefined,
    ratingAvg: pg.ratingAvg || 0,
    ratingCount: pg.ratingCount || 0,
    createdAt: pg.createdAt,
    myRole,
    isFollowing,
    // Chỉ quản trị viên thấy danh sách người quản trị (đã populate)
    admins: isAdmin ? [pg.owner, ...pg.admins].filter((u: Doc) => u.name).map(userToJson) : undefined,
    team: myRole ? teamToJson(pg) : undefined,
  };
}
