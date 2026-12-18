import { describe, it, expect } from 'vitest';
import { titleForPath, APP_NAME } from '../../src/utils/pageTitle';
import { isSystemNotification, notificationPlain } from '../../src/utils/notificationText';
import { REACTIONS, REACTION_TYPES } from '../../src/utils/reactions';
import { actionLabel, auditDetails, formatDateTime } from '../../src/utils/adminLabels';
import { snippet, postHref } from '../../src/utils/searchFormat';
import { formatBirthday, todayMonthDay } from '../../src/utils/profileInfo';
import { cleanPoll, emptyPoll, PollDraft } from '../../src/utils/poll';
import { commentRelevance, RELEVANCE_POINTS, CommentViewer } from '../../src/utils/commentRanking';
import { postScore } from '../../src/utils/feedScore';
import { greetingFor, givenName } from '../../src/utils/greeting';
import { pollTimeLeft, pollEnded } from '../../src/utils/community';
import { frameClass, AVATAR_FRAMES } from '../../src/utils/avatarFrames';
import { NotificationItem, Post, User } from '../../src/types';

// Ma trận cho các hàm tiện ích nhỏ của giao diện (src/utils) chưa có ma trận riêng:
// tiêu đề tab, chữ thông báo, nhãn quản trị, đoạn trích tìm kiếm, sinh nhật, thăm dò, xếp hạng bình luận, lời chào...
// Mỗi bảng liệt kê đầu vào → kết quả mong đợi, đọc như một bảng đặc tả.

// ───────────────────────── Tiêu đề tab (titleForPath) ─────────────────────────

const EXACT_TITLES: [path: string, title: string][] = [
  ['/', 'Bảng tin'],
  ['/login', 'Đăng nhập'],
  ['/register', 'Đăng ký'],
  ['/forgot-password', 'Quên mật khẩu'],
  ['/reset-password', 'Đặt lại mật khẩu'],
  ['/verify-email', 'Xác minh email'],
  ['/settings/profile', 'Chỉnh sửa hồ sơ'],
  ['/settings', 'Cài đặt'],
  ['/settings/blocked', 'Danh sách chặn'],
  ['/friends', 'Bạn bè'],
  ['/notifications', 'Thông báo'],
  ['/saved', 'Đã lưu'],
  ['/memories', 'Kỷ niệm'],
  ['/groups', 'Nhóm'],
  ['/pages', 'Trang'],
  ['/reels', 'Reels'],
  ['/search', 'Tìm kiếm'],
  ['/admin', 'Quản trị · Tổng quan'],
  ['/admin/users', 'Quản trị · Người dùng'],
  ['/admin/posts', 'Quản trị · Bài viết'],
  ['/admin/comments', 'Quản trị · Bình luận'],
  ['/admin/groups', 'Quản trị · Nhóm & Trang'],
  ['/admin/reports', 'Quản trị · Báo cáo'],
  ['/admin/announcements', 'Quản trị · Thông báo hệ thống'],
  ['/admin/audit', 'Quản trị · Nhật ký'],
];

describe('titleForPath — trang cố định', () => {
  it.each(EXACT_TITLES)('%s → "%s · SocialNet"', (path, title) => {
    expect(titleForPath(path)).toBe(`${title} · ${APP_NAME}`);
  });

  it.each(EXACT_TITLES.filter(([path]) => path !== '/'))('%s/ (thừa "/" ở cuối) → vẫn "%s"', (path, title) => {
    expect(titleForPath(`${path}/`)).toBe(`${title} · ${APP_NAME}`);
  });
});

describe('titleForPath — trang có tham số và trang lạ', () => {
  it.each([
    ['/profile/u1', 'Trang cá nhân'],
    ['/profile/64b0f0f0f0f0f0f0f0f0f0f0', 'Trang cá nhân'],
    ['/hashtag/vui', 'Hashtag'],
    ['/hashtag/việt', 'Hashtag'],
    ['/groups/g1', 'Nhóm'],
    ['/groups/g1/', 'Nhóm'],
    ['/pages/pg1', 'Trang'],
    ['/post/p1', 'Bài viết'],
    ['/post/p1/', 'Bài viết'],
  ])('%s → "%s · SocialNet"', (path, title) => {
    expect(titleForPath(path)).toBe(`${title} · ${APP_NAME}`);
  });

  it.each(['/khong-co', '/admin/khong-co', '/settingsx', '/profile', '/hashtag', '/postx/1', ''])('"%s" → chỉ "SocialNet"', (path) => {
    expect(titleForPath(path)).toBe(APP_NAME);
  });
});

// ───────────────────────── Chữ thông báo ─────────────────────────

const actor = { id: 'u2', name: 'Lan Anh' } as User;
const notification = (targetType: NotificationItem['targetType'], content = 'đã thích bài viết của bạn') =>
  ({ id: 'n1', userId: 'u1', actor, type: 'like', content, targetType, isRead: false, createdAt: '2026-01-01T00:00:00Z' }) as NotificationItem;

describe('Thông báo — thông báo hệ thống không lộ tên quản trị viên', () => {
  it.each([['post'], ['profile'], ['group'], ['page'], [undefined]] as const)('targetType %s → thông báo thường, có tên người gây ra', (targetType) => {
    const n = notification(targetType);
    expect(isSystemNotification(n)).toBe(false);
    expect(notificationPlain(n)).toBe('Lan Anh đã thích bài viết của bạn');
  });

  it.each(['Bảo trì lúc 22h', 'Bài viết của bạn đã bị gỡ', ''])('targetType system, nội dung "%s" → "Hệ thống: …"', (content) => {
    const n = notification('system', content);
    expect(isSystemNotification(n)).toBe(true);
    expect(notificationPlain(n)).toBe(`Hệ thống: ${content}`);
    expect(notificationPlain(n)).not.toContain('Lan Anh');
  });
});

// ───────────────────────── Cảm xúc ─────────────────────────

describe('REACTIONS — 6 loại cảm xúc', () => {
  it('đúng thứ tự trên thanh chọn: thích, yêu thích, haha, wow, buồn, phẫn nộ', () => {
    expect(REACTION_TYPES).toEqual(['like', 'love', 'haha', 'wow', 'sad', 'angry']);
  });

  it.each(REACTION_TYPES)('"%s" có emoji, nhãn tiếng Việt và lớp màu chữ Tailwind', (type) => {
    const { emoji, label, color } = REACTIONS[type];
    expect(emoji.length).toBeGreaterThan(0);
    expect(label.length).toBeGreaterThan(0);
    expect(color).toMatch(/^text-[a-z]+-\d{3}$/);
  });

  it('nhãn và emoji không trùng nhau', () => {
    expect(new Set(REACTION_TYPES.map((t) => REACTIONS[t].label)).size).toBe(6);
    expect(new Set(REACTION_TYPES.map((t) => REACTIONS[t].emoji)).size).toBe(6);
  });
});

// ───────────────────────── Nhật ký quản trị ─────────────────────────

describe('actionLabel — mã hành động → câu tiếng Việt', () => {
  it.each([
    ['user.ban', 'Khoá tài khoản'],
    ['user.unban', 'Mở khoá tài khoản'],
    ['user.role', 'Đổi quyền người dùng'],
    ['post.delete', 'Gỡ bài viết / reel'],
    ['comment.delete', 'Gỡ bình luận'],
    ['group.delete', 'Gỡ nhóm'],
    ['page.delete', 'Gỡ trang'],
    ['report.resolve', 'Xác nhận báo cáo'],
    ['report.dismiss', 'Bỏ qua báo cáo'],
    ['announcement.create', 'Gửi thông báo hệ thống'],
    ['announcement.delete', 'Xoá thông báo hệ thống'],
  ])('%s → "%s"', (code, label) => {
    expect(actionLabel(code)).toBe(label);
  });

  it.each(['user.unknown', 'abc', ''])('mã lạ "%s" → hiện nguyên mã (không mất thông tin)', (code) => {
    expect(actionLabel(code)).toBe(code);
  });
});

describe('auditDetails — chi tiết một dòng nhật ký', () => {
  it('không có chi tiết → chuỗi rỗng', () => {
    expect(auditDetails(undefined)).toBe('');
    expect(auditDetails({})).toBe('');
  });

  // Mọi tổ hợp của 3 trường hay gặp: lý do (không có / rỗng / có), quyền (không có / admin / user), đã gỡ (không có / true / false).
  const REASONS = [[undefined, null], ['', null], ['Spam', 'Lý do: Spam']] as const;
  const ROLES = [[undefined, null], ['admin', 'Cấp quyền quản trị'], ['user', 'Thu hồi quyền quản trị']] as const;
  const REMOVED = [[undefined, null], [true, 'Đã gỡ nội dung'], [false, null]] as const;
  const rows = REASONS.flatMap(([reason, reasonText]) =>
    ROLES.flatMap(([role, roleText]) =>
      REMOVED.map(([removed, removedText]) => {
        const details: Record<string, unknown> = {};
        if (reason !== undefined) details.reason = reason;
        if (role !== undefined) details.role = role;
        if (removed !== undefined) details.removed = removed;
        const expected = [reasonText, roleText, removedText].filter(Boolean).join(' · ');
        return [JSON.stringify(details), details, expected] as const;
      })
    )
  );
  it.each(rows)('%s → "%s"', (_label, details, expected) => {
    expect(auditDetails(details)).toBe(expected);
  });

  it.each([
    [{ title: 'Bảo trì' }, '"Bảo trì"'],
    [{ note: 'Đã xử lý' }, 'Ghi chú: Đã xử lý'],
    [{ note: '' }, ''],
    [{ reason: 42 }, ''],
    [{ role: 1 }, ''],
    [{ reason: 'Spam', role: 'admin', title: 'T', removed: true, note: 'N' }, 'Lý do: Spam · Cấp quyền quản trị · "T" · Đã gỡ nội dung · Ghi chú: N'],
  ])('%j → "%s"', (details, expected) => {
    expect(auditDetails(details)).toBe(expected);
  });
});

describe('formatDateTime — giờ trước, ngày sau (kiểu Việt Nam)', () => {
  it.each([
    ['2026-11-05T14:30:00', '14:30 05/11/2026'],
    ['2026-01-01T00:00:00', '00:00 01/01/2026'],
    ['2026-12-31T23:59:00', '23:59 31/12/2026'],
    ['2024-02-29T08:05:00', '08:05 29/02/2024'],
  ])('%s (giờ máy) → "%s"', (iso, expected) => {
    expect(formatDateTime(iso)).toBe(expected);
  });

  it.each([undefined, ''])('không có ngày (%s) → chuỗi rỗng', (iso) => {
    expect(formatDateTime(iso)).toBe('');
  });
});

// ───────────────────────── Kết quả tìm kiếm ─────────────────────────

describe('postHref — bấm kết quả tìm kiếm thì mở đúng chỗ', () => {
  // Chỉ reel mở ở mục Reels; mọi bài khác (kể cả bài nhóm, bài của Trang) mở thẳng trang xem bài.
  it.each([
    [false, false, false, '/post/p1'],
    [false, false, true, '/post/p1'],
    [false, true, false, '/reels?reel=p1'],
    [false, true, true, '/reels?reel=p1'],
    [true, false, false, '/post/p1'],
    [true, false, true, '/post/p1'],
    [true, true, false, '/reels?reel=p1'],
    [true, true, true, '/reels?reel=p1'],
  ])('nhóm=%s reel=%s trang=%s → %s', (inGroup, isReel, onPage, expected) => {
    const post = { id: 'p1', groupId: inGroup ? 'g1' : undefined, kind: isReel ? 'reel' : undefined, pageId: onPage ? 'pg1' : undefined } as Post;
    expect(postHref(post)).toBe(expected);
  });
});

describe('snippet — đoạn trích quanh từ khoá', () => {
  it.each([
    ['  a   b  ', 'a b'],
    ['dòng 1\n\ndòng 2', 'dòng 1 dòng 2'],
    ['', ''],
    ['ngắn gọn', 'ngắn gọn'],
  ])('nội dung ngắn %j → gộp khoảng trắng, giữ nguyên: %j', (text, expected) => {
    expect(snippet(text, 'x')).toBe(expected);
  });

  // Nội dung dài 60 từ: "từ0 từ1 … từ59" (khoảng 300 ký tự).
  const long = Array.from({ length: 60 }, (_, i) => `từ${i}`).join(' ');
  const cases = [0, 3, 10, 30, 50, 59].flatMap((word) => [40, 120].map((max) => [word, max] as const));
  it.each(cases)('từ khoá "từ%i", tối đa %i ký tự → có từ khoá, đúng độ dài, "…" đúng chỗ', (word, max) => {
    const result = snippet(long, `từ${word}`, max);
    const body = result.replace(/^…/, '').replace(/…$/, '');
    expect(body.length).toBe(max);
    expect(body).toContain(`từ${word}`);
    expect(result.startsWith('…')).toBe(!long.startsWith(body));
    expect(result.endsWith('…')).toBe(!long.endsWith(body));
  });

  it('không tìm thấy từ khoá → lấy từ đầu bài, "…" ở cuối', () => {
    const result = snippet(long, 'không-có', 50);
    expect(result).toBe(`${long.slice(0, 50)}…`);
  });

  it('từ khoá dạng "#tag" và CHỮ HOA vẫn tìm đúng chỗ', () => {
    expect(snippet(long, '#từ30', 40)).toContain('từ30');
    expect(snippet(long, 'TỪ30', 40)).toContain('từ30');
  });
});

// ───────────────────────── Sinh nhật ─────────────────────────

describe('formatBirthday — "MM-DD" → "D tháng M"', () => {
  const rows = Array.from({ length: 12 }, (_, i) => i + 1).flatMap((month) =>
    [1, 15, 28].map((day) => [`${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`, `${day} tháng ${month}`])
  );
  it.each([...rows, ['02-29', '29 tháng 2'], ['12-31', '31 tháng 12']])('%s → "%s"', (monthDay, expected) => {
    expect(formatBirthday(monthDay)).toBe(expected);
  });
});

describe('todayMonthDay — ngày hôm nay dạng "MM-DD" (có số 0 ở đầu)', () => {
  const dates = Array.from({ length: 12 }, (_, month) => new Date(2026, month, month + 1));
  it.each([...dates, new Date(2024, 1, 29), new Date(2026, 11, 31)])('%s', (date) => {
    const expected = `${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
    expect(todayMonthDay(date)).toBe(expected);
    expect(formatBirthday(todayMonthDay(date))).toBe(`${date.getDate()} tháng ${date.getMonth() + 1}`);
  });
});

// ───────────────────────── Thăm dò ý kiến ─────────────────────────

describe('cleanPoll — làm sạch thăm dò trước khi gửi', () => {
  it.each([
    ['chưa có thăm dò', null, undefined],
    ['thăm dò trống mới tạo', emptyPoll(), undefined],
    ['chỉ 1 lựa chọn có chữ', { options: ['A', ''], multiple: false }, undefined],
    ['toàn khoảng trắng', { options: ['  ', '\t'], multiple: false }, undefined],
    ['2 lựa chọn', { options: ['A', 'B'], multiple: false }, { options: ['A', 'B'], multiple: false }],
    ['cắt khoảng trắng hai đầu', { options: ['  A ', ' B'], multiple: false }, { options: ['A', 'B'], multiple: false }],
    ['bỏ lựa chọn rỗng xen giữa', { options: ['A', '', 'B', ' '], multiple: true }, { options: ['A', 'B'], multiple: true }],
    ['giữ thời hạn', { options: ['A', 'B'], multiple: false, durationHours: 24 }, { options: ['A', 'B'], multiple: false, durationHours: 24 }],
  ] as [string, PollDraft | null, unknown][])('%s', (_label, draft, expected) => {
    expect(cleanPoll(draft)).toEqual(expected);
  });
});

describe('pollTimeLeft / pollEnded — thời gian còn lại của thăm dò', () => {
  const NOW = new Date('2026-06-01T12:00:00Z').getTime();
  const HOUR = 3_600_000;
  const at = (ms: number) => new Date(NOW + ms).toISOString();
  it.each([
    ['đã qua 1 giờ', at(-HOUR), 'Đã kết thúc', true],
    ['đúng lúc hết hạn', at(0), 'Đã kết thúc', true],
    ['còn 1 mili giây', at(1), 'Còn 1 giờ', false],
    ['còn 59 phút', at(59 * 60_000), 'Còn 1 giờ', false],
    ['còn đúng 1 giờ', at(HOUR), 'Còn 1 giờ', false],
    ['còn 1 giờ 1 mili giây', at(HOUR + 1), 'Còn 2 giờ', false],
    ['còn 23 giờ', at(23 * HOUR), 'Còn 23 giờ', false],
    ['còn 23 giờ 30 phút', at(23.5 * HOUR), 'Còn 1 ngày', false],
    ['còn đúng 24 giờ', at(24 * HOUR), 'Còn 1 ngày', false],
    ['còn 25 giờ', at(25 * HOUR), 'Còn 2 ngày', false],
    ['còn 48 giờ', at(48 * HOUR), 'Còn 2 ngày', false],
    ['còn 7 ngày', at(7 * 24 * HOUR), 'Còn 7 ngày', false],
    ['còn 30 ngày', at(30 * 24 * HOUR), 'Còn 30 ngày', false],
  ])('%s → "%s", đã kết thúc = %s', (_label, endsAt, text, ended) => {
    expect(pollTimeLeft(endsAt, NOW)).toBe(text);
    expect(pollEnded(endsAt, NOW)).toBe(ended);
  });

  it('không có hạn → không hiện thời gian, chưa bao giờ kết thúc', () => {
    expect(pollTimeLeft(undefined, NOW)).toBe('');
    expect(pollEnded(undefined, NOW)).toBe(false);
  });
});

// ───────────────────────── Xếp hạng bình luận "Phù hợp nhất" ─────────────────────────

describe('commentRelevance — điểm của một bình luận', () => {
  const viewer: CommentViewer = { viewerId: 'me', postAuthorId: 'author', friendIds: new Set(['friend', 'author-friend']) };
  const { mine, postAuthor, friend, perReaction, perReply } = RELEVANCE_POINTS;
  const AUTHORS: [label: string, authorId: string, base: number, who?: CommentViewer][] = [
    ['của chính mình', 'me', mine],
    ['của chủ bài viết', 'author', postAuthor],
    ['của bạn bè', 'friend', friend],
    ['của người lạ', 'stranger', 0],
    ['mình cũng là chủ bài viết', 'me', mine + postAuthor, { ...viewer, postAuthorId: 'me' }],
    ['chủ bài viết là bạn bè', 'author-friend', postAuthor + friend, { ...viewer, postAuthorId: 'author-friend' }],
    ['khách chưa đăng nhập xem bình luận người lạ', 'stranger', 0, { postAuthorId: 'author', friendIds: new Set<string>() }],
  ];
  const COUNTS: [reactions: number, replies: number][] = [
    [0, 0],
    [3, 0],
    [0, 2],
    [4, 5],
  ];
  const rows = AUTHORS.flatMap(([label, authorId, base, who]) =>
    COUNTS.map(([reactions, replies]) => [label, reactions, replies, authorId, base + reactions * perReaction + replies * perReply, who ?? viewer] as const)
  );
  it.each(rows)('bình luận %s, %i cảm xúc, %i trả lời', (_label, reactions, replies, authorId, expected, who) => {
    expect(commentRelevance({ authorId, reactions, replies }, who)).toBe(expected);
  });
});

describe('postScore — điểm tương tác của bài (cảm xúc ×1, bình luận ×2, chia sẻ ×3)', () => {
  it.each([
    [0, 0, 0, 0],
    [1, 0, 0, 1],
    [0, 1, 0, 2],
    [0, 0, 1, 3],
    [5, 2, 1, 12],
    [10, 10, 10, 60],
  ])('%i cảm xúc, %i bình luận, %i chia sẻ → %i điểm', (reactions, commentsCount, sharesCount, expected) => {
    const post = { reactions: Array.from({ length: reactions }, (_, i) => ({ type: 'like' as const, userId: `u${i}`, userName: '' })), commentsCount, sharesCount };
    expect(postScore(post)).toBe(expected);
  });
});

// ───────────────────────── Lời chào đầu bảng tin ─────────────────────────

describe('greetingFor — lời chào theo từng giờ trong ngày', () => {
  const expectedFor = (hour: number) => {
    if (hour >= 5 && hour <= 10) return 'Chào buổi sáng';
    if (hour >= 11 && hour <= 12) return 'Chào buổi trưa';
    if (hour >= 13 && hour <= 17) return 'Chào buổi chiều';
    return 'Chào buổi tối';
  };
  it.each(Array.from({ length: 24 }, (_, hour) => [hour, expectedFor(hour)]))('%ih → "%s"', (hour, greeting) => {
    expect(greetingFor(new Date(2026, 0, 1, hour, 30))).toBe(greeting);
  });
});

describe('givenName — tên gọi là chữ cuối trong họ tên', () => {
  it.each([
    ['Trần Xuân Hoàng', 'Hoàng'],
    ['  Lan  ', 'Lan'],
    ['Nguyễn   Văn   An', 'An'],
    ['Minh\tAnh', 'Anh'],
    ['An', 'An'],
  ])('"%s" → "%s"', (fullName, expected) => {
    expect(givenName(fullName)).toBe(expected);
  });
});

// ───────────────────────── Khung ảnh đại diện ─────────────────────────

describe('frameClass — lớp CSS của khung ảnh đại diện', () => {
  it.each(AVATAR_FRAMES.map((f) => [f.key, f.className]))('khung "%s" → "%s"', (key, className) => {
    expect(frameClass(key)).toBe(className);
  });

  it.each([undefined, '', 'khong-co'])('khung lạ (%s) → không có lớp nào', (key) => {
    expect(frameClass(key)).toBe('');
  });
});
