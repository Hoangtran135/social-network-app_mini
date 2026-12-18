import { describe, it, expect } from 'vitest';
import { reactPostSchema, announcementSchema, updateProfileSchema, pollInput, AVATAR_FRAMES, SOCIAL_PLATFORMS, PURPOSES } from '../../server/validation';
import { REPORT_REASONS, REPORT_TARGETS } from '../../server/models/Report';
import { PAGE_CATEGORIES, PAGE_CTA_LABELS } from '../../server/models/Page';
import { RELATIONSHIP_STATUSES } from '../../server/models/User';
import { REACTION_TYPES } from '../../src/utils/reactions';
import { REPORT_REASON_LABELS, REPORT_TARGET_LABELS, ANNOUNCEMENT_TYPE_LABELS, actionLabel } from '../../src/utils/adminLabels';
import { CTA_LABELS } from '../../src/utils/community';
import { PAGE_CATEGORIES as CLIENT_PAGE_CATEGORIES } from '../../src/components/page/pageUi';
import { RELATIONSHIP_LABELS } from '../../src/utils/profileInfo';
import { SOCIAL_PLATFORMS as CLIENT_SOCIAL_PLATFORMS, SOCIAL_URL_MAX, isValidSocialUrl } from '../../src/utils/socialLinks';
import { AVATAR_FRAMES as CLIENT_AVATAR_FRAMES } from '../../src/utils/avatarFrames';
import { PURPOSES as CLIENT_PURPOSES } from '../../src/utils/topics';
import { cleanPoll, emptyPoll, PollDraft } from '../../src/utils/poll';

// Đồng bộ giao diện ↔ server.
// Nhiều danh sách giá trị cố định (loại cảm xúc, lý do báo cáo, nút kêu gọi của trang, khung ảnh đại diện...) được viết ở CẢ HAI phía:
// server dùng để kiểm tra dữ liệu, giao diện dùng để hiện nhãn tiếng Việt / ô chọn. Thêm giá trị ở một bên mà quên bên kia thì:
//  - server có, giao diện thiếu → giao diện hiện mã thô ("sign_up") hoặc không có ô để chọn;
//  - giao diện có, server thiếu → người dùng chọn xong bấm lưu thì bị lỗi 400.
// Ngoài ra luật kiểm tra (liên kết mạng xã hội, thăm dò ý kiến) phía giao diện phải khớp luật phía server.

/** Tạo nhóm test: hai danh sách phải chứa đúng cùng các giá trị (không thừa, không thiếu). */
function expectSameValues(name: string, serverValues: readonly string[], clientValues: readonly string[]) {
  describe(name, () => {
    it('hai phía có cùng số lượng giá trị', () => {
      expect(clientValues.length).toBe(serverValues.length);
    });
    it.each([...serverValues])('server có "%s" → giao diện cũng có', (value) => {
      expect(clientValues).toContain(value);
    });
    it.each([...clientValues])('giao diện có "%s" → server cũng chấp nhận', (value) => {
      expect(serverValues).toContain(value);
    });
  });
}

expectSameValues('Loại cảm xúc (thả cảm xúc bài viết / bình luận)', reactPostSchema.shape.type.options, REACTION_TYPES);
expectSameValues('Lý do báo cáo vi phạm', REPORT_REASONS, Object.keys(REPORT_REASON_LABELS));
expectSameValues('Loại nội dung bị báo cáo', REPORT_TARGETS, Object.keys(REPORT_TARGET_LABELS));
expectSameValues('Loại thông báo hệ thống', announcementSchema.shape.type.unwrap().options, Object.keys(ANNOUNCEMENT_TYPE_LABELS));
expectSameValues('Nút kêu gọi hành động (CTA) của trang', PAGE_CTA_LABELS, Object.keys(CTA_LABELS));
expectSameValues('Danh mục trang', PAGE_CATEGORIES, CLIENT_PAGE_CATEGORIES.map((c) => c.key));
expectSameValues('Tình trạng mối quan hệ', RELATIONSHIP_STATUSES, Object.keys(RELATIONSHIP_LABELS));
expectSameValues('Mạng xã hội gắn vào hồ sơ', SOCIAL_PLATFORMS, CLIENT_SOCIAL_PLATFORMS.map((p) => p.key));
expectSameValues('Khung ảnh đại diện', AVATAR_FRAMES, CLIENT_AVATAR_FRAMES.map((f) => f.key));
expectSameValues('Mục đích dùng mạng xã hội (lúc đăng ký)', PURPOSES, CLIENT_PURPOSES.map((p) => p.id));

describe('Nhật ký quản trị — mọi mã hành động server ghi đều có câu tiếng Việt', () => {
  // Các mã được ghi trong server/routes/admin/*.ts (users.ts, content.ts, reports.ts, announcements.ts).
  const SERVER_ACTIONS = ['user.ban', 'user.unban', 'user.role', 'post.delete', 'comment.delete', 'group.delete', 'page.delete', 'report.resolve', 'report.dismiss', 'announcement.create', 'announcement.delete'];
  it.each(SERVER_ACTIONS)('"%s" → có nhãn (không hiện mã thô)', (code) => {
    expect(actionLabel(code)).not.toBe(code);
  });
});

describe('Liên kết mạng xã hội — giao diện và server đánh giá giống nhau', () => {
  /** Server có chấp nhận liên kết này không (thử với ô Facebook). */
  const serverAccepts = (url: string) => updateProfileSchema.safeParse({ socialLinks: { facebook: url } }).success;
  it.each([
    ['để trống (xoá liên kết)', ''],
    ['chỉ có khoảng trắng', '   '],
    ['https bình thường', 'https://facebook.com/ten-ban'],
    ['http', 'http://example.com'],
    ['viết hoa HTTPS', 'HTTPS://EXAMPLE.COM'],
    ['có khoảng trắng hai đầu', '  https://github.com/a  '],
    ['có query và #', 'https://a.com/path?x=1&y=2#top'],
    ['tên miền tiếng Việt', 'https://ví-dụ.vn'],
    ['đúng 300 ký tự', `https://${'a'.repeat(SOCIAL_URL_MAX - 8)}`],
    ['301 ký tự (quá dài)', `https://${'a'.repeat(SOCIAL_URL_MAX - 7)}`],
    ['thiếu http(s)://', 'facebook.com/ten-ban'],
    ['chỉ có https://', 'https://'],
    ['thiếu một dấu gạch chéo', 'http:/example.com'],
    ['bắt đầu bằng //', '//example.com'],
    ['ftp://', 'ftp://example.com'],
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:text/html,hi'],
    ['vbscript:', 'vbscript:msgbox'],
    ['có dấu cách ở giữa', 'https://a b.com'],
    ['có tab ở giữa', 'https://a.com/\tx'],
    ['có thẻ <script>', 'https://a.com/<script>'],
    ['có dấu nháy kép', 'https://a.com/"x'],
    ["có dấu nháy đơn", "https://a.com/'x"],
  ])('%s', (_label, url) => {
    expect(isValidSocialUrl(url)).toBe(serverAccepts(url));
  });
});

describe('Thăm dò ý kiến — thứ giao diện gửi lên luôn được server chấp nhận', () => {
  // Trình soạn (PollEditor) cho 2–6 lựa chọn, mỗi lựa chọn tối đa 100 ký tự, thời hạn: không giới hạn / 1 ngày / 3 ngày / 1 tuần.
  const GOOD: [string, PollDraft][] = [
    ['2 lựa chọn', { options: ['Có', 'Không'], multiple: false }],
    ['6 lựa chọn', { options: ['A', 'B', 'C', 'D', 'E', 'F'], multiple: false }],
    ['chọn nhiều', { options: ['A', 'B', 'C'], multiple: true }],
    ['khoảng trắng thừa', { options: ['  Có ', ' Không  '], multiple: false }],
    ['lựa chọn rỗng xen giữa', { options: ['A', '', 'B', '   '], multiple: false }],
    ['lựa chọn dài đúng 100 ký tự', { options: ['a'.repeat(100), 'b'], multiple: false }],
    ['hạn 1 ngày', { options: ['A', 'B'], multiple: false, durationHours: 24 }],
    ['hạn 3 ngày', { options: ['A', 'B'], multiple: false, durationHours: 72 }],
    ['hạn 1 tuần', { options: ['A', 'B'], multiple: false, durationHours: 168 }],
  ];
  it.each(GOOD)('%s → cleanPoll xong, server chấp nhận', (_label, draft) => {
    expect(pollInput.safeParse(cleanPoll(draft)).success).toBe(true);
  });

  const BAD: [string, PollDraft][] = [
    ['thăm dò trống', emptyPoll()],
    ['chỉ 1 lựa chọn có chữ', { options: ['A', ''], multiple: false }],
    ['toàn khoảng trắng', { options: ['  ', '\t'], multiple: false }],
  ];
  it.each(BAD)('%s → giao diện không gửi (cleanPoll = undefined), server cũng từ chối', (_label, draft) => {
    expect(cleanPoll(draft)).toBeUndefined();
    expect(pollInput.safeParse(draft).success).toBe(false);
  });
});
