import { describe, it, expect } from 'vitest';
import {
  pollInput, voteSchema, registerSchema, updateProfileSchema, createPostSchema, updatePostSchema, pinCommentSchema,
  updateCommentSchema, reactStorySchema, createStorySchema, setThemeSchema, createReelSchema, createPageSchema, updatePageSchema,
  pageAdminSchema, createPagePostSchema, createGroupSchema, updateGroupSchema, joinGroupSchema, setMemberRoleSchema, transferGroupSchema,
  createGroupPostSchema, reportGroupPostSchema, resolveReportSchema, createReportSchema, banUserSchema, setUserRoleSchema,
  handleReportSchema, announcementSchema, signalsSchema, reviewSchema, createEventSchema, rsvpSchema, isValidBirthDate, isOldEnough, MIN_AGE,
  PURPOSES, AVATAR_FRAMES, SOCIAL_PLATFORMS, STORY_EMOJIS, CHAT_THEME_COLORS,
} from '../../server/validation';
import { PAGE_CATEGORIES, PAGE_CTA_LABELS } from '../../server/models/Page';
import { REPORT_TARGETS, REPORT_REASONS } from '../../server/models/Report';
import { SIGNAL_TYPES } from '../../server/models/Signal';
import { RELATIONSHIP_STATUSES, GENDERS } from '../../server/models/User';
import { TOPIC_IDS } from '../../server/utils/topics';

// MA TRẬN SCHEMA: với MỌI trường của MỌI schema chưa có trong matrix-validation.test.ts, thử một loạt giá trị biên
// (đúng ngưỡng, vượt 1 đơn vị, sai kiểu, bỏ trống...) và so với luật đã khai báo ở thư mục server/validation/.
// Mỗi "bộ sinh ca" bên dưới trả về danh sách [mô tả, giá trị, hợp lệ?]; hàm checkField ghép giá trị vào một object hợp lệ rồi kiểm tra.

type Case = [label: string, value: unknown, valid: boolean];
type Schema = { safeParse: (data: unknown) => { success: boolean } };

const ID = '64b0f0f0f0f0f0f0f0f0f0f0';
/** Đánh dấu "bỏ trống trường này" (xoá khỏi object). */
const MISSING = Symbol('missing');
const ok = (schema: Schema, data: unknown) => schema.safeParse(data).success;

/** Kiểm tra từng ca của một trường: ghép vào object hợp lệ `base` rồi so kết quả. */
function checkField(schemaName: string, schema: Schema, base: Record<string, unknown>, field: string, cases: Case[]) {
  describe(`${schemaName}.${field}`, () => {
    for (const [label, value, valid] of cases) {
      it(`${label} → ${valid ? 'hợp lệ' : 'bị từ chối'}`, () => {
        const data: Record<string, unknown> = { ...base };
        if (value === MISSING) delete data[field];
        else data[field] = value;
        expect(ok(schema, data)).toBe(valid);
      });
    }
  });
}

/** Ca "sai kiểu" dùng chung cho mọi trường: số, boolean, null, mảng, object đều bị từ chối. */
const wrongTypes = (except: string[] = []): Case[] =>
  ([['số 123', 123], ['boolean true', true], ['null', null], ['mảng rỗng', []], ['object rỗng', {}]] as [string, unknown][])
    .filter(([label]) => !except.includes(label))
    .map(([label, value]) => [label, value, false]);

/** Chuỗi có giới hạn độ dài [min, max], được cắt khoảng trắng hai đầu (trim). required = phải có mặt. */
function textCases(max: number, { min = 0, required = false, trims = true } = {}): Case[] {
  const cases: Case[] = [
    ['chuỗi rỗng', '', min === 0],
    [`${max} ký tự (đúng giới hạn)`, 'a'.repeat(max), true],
    [`${max + 1} ký tự (vượt 1)`, 'a'.repeat(max + 1), false],
    ['tiếng Việt có dấu', 'Xin chào Việt Nam'.slice(0, max), min <= Math.min(max, 17)],
    ['bỏ trống', MISSING, !required],
    ...wrongTypes(),
  ];
  if (min > 0) {
    cases.push([`${min} ký tự (tối thiểu)`, 'a'.repeat(min), true]);
    cases.push([`${min - 1} ký tự (thiếu 1)`, 'a'.repeat(min - 1), false]);
  }
  if (trims) {
    cases.push(['toàn khoảng trắng (cắt xong thành rỗng)', '   ', min === 0]);
    cases.push([`${max} ký tự + khoảng trắng hai đầu (được cắt)`, `  ${'a'.repeat(max)}  `, true]);
  }
  return cases;
}

/** Một trong các giá trị cho trước. */
function enumCases(values: readonly string[], { required = false, nullable = false } = {}): Case[] {
  const first = values[0];
  const cases: Case[] = values.map((v) => [`"${v}"`, v, true] as Case);
  if (first.toUpperCase() !== first) cases.push([`"${first.toUpperCase()}" (sai hoa / thường)`, first.toUpperCase(), false]);
  cases.push([`" ${first}" (thừa khoảng trắng)`, ` ${first}`, false]);
  cases.push(['chuỗi rỗng', '', values.includes('')]);
  cases.push(['giá trị không có trong danh sách', 'khong-hop-le', false]);
  cases.push(['số 1', 1, false]);
  cases.push(['null', null, nullable]);
  cases.push(['bỏ trống', MISSING, !required]);
  return cases;
}

/** Id dạng 24 ký tự hex (định dạng ObjectId của MongoDB). */
function idCases({ required = true } = {}): Case[] {
  return [
    ['id hợp lệ', ID, true],
    ['id viết hoa', ID.toUpperCase(), true],
    ['23 ký tự', ID.slice(1), false],
    ['25 ký tự', `${ID}0`, false],
    ['có ký tự không phải hex', `g${ID.slice(1)}`, false],
    ['chuỗi rỗng', '', false],
    ['bỏ trống', MISSING, !required],
    ...wrongTypes(),
  ];
}

/** Đường dẫn tệp: trong site hoặc http(s)://; chặn javascript:, data:, vbscript:... (kể cả khi chèn khoảng trắng / ký tự điều khiển ở đầu). */
function urlCases({ required = false, allowEmpty = true } = {}): Case[] {
  return [
    ['/uploads/a.png', '/uploads/a.png', true],
    ['https://', 'https://cdn.example.com/a.png', true],
    ['http://', 'http://example.com/a.png', true],
    ['HTTPS:// viết hoa', 'HTTPS://EXAMPLE.COM/A.PNG', true],
    ['đường dẫn tương đối', 'uploads/a.png', true],
    ['chuỗi rỗng', '', allowEmpty],
    ['2000 ký tự', `/${'x'.repeat(1999)}`, true],
    ['2001 ký tự', `/${'x'.repeat(2000)}`, false],
    ['javascript:', 'javascript:alert(1)', false],
    ['JavaScript: viết hoa', 'JavaScript:alert(1)', false],
    ['khoảng trắng + javascript:', '  javascript:alert(1)', false],
    ['tab + javascript:', '\tjavascript:alert(1)', false],
    ['ký tự điều khiển + javascript:', '\u0001javascript:alert(1)', false],
    ['data:', 'data:image/png;base64,AAAA', false],
    ['vbscript:', 'vbscript:msgbox(1)', false],
    ['file:', 'file:///etc/passwd', false],
    ['ftp:', 'ftp://example.com/a.png', false],
    ['bỏ trống', MISSING, !required],
    ...wrongTypes(),
  ];
}

/** true / false thật sự (không nhận "true", 1, 0). */
function boolCases({ required = false } = {}): Case[] {
  return [
    ['true', true, true],
    ['false', false, true],
    ['chuỗi "true"', 'true', false],
    ['số 1', 1, false],
    ['số 0', 0, false],
    ['null', null, false],
    ['bỏ trống', MISSING, !required],
  ];
}

/** Số nguyên trong [min, max]. */
function intCases(min: number, max: number, { required = false } = {}): Case[] {
  return [
    [`${min} (nhỏ nhất)`, min, true],
    [`${max} (lớn nhất)`, max, true],
    [`${min - 1} (dưới 1)`, min - 1, false],
    [`${max + 1} (trên 1)`, max + 1, false],
    ['số lẻ thập phân', min + 0.5, false],
    ['chuỗi số', String(min), false],
    ['NaN', NaN, false],
    ['Infinity', Infinity, false],
    ['null', null, false],
    ['bỏ trống', MISSING, !required],
  ];
}

/** Mảng có từ `min` đến `max` phần tử; `item` = một phần tử hợp lệ, `badItem` = một phần tử sai. */
function arrayCases(item: unknown, badItem: unknown, max: number, { min = 0, required = false } = {}): Case[] {
  const cases: Case[] = [
    ['mảng rỗng', [], min === 0],
    [`${max} phần tử (tối đa)`, Array(max).fill(item), true],
    [`${max + 1} phần tử (vượt 1)`, Array(max + 1).fill(item), false],
    ['có một phần tử sai', [badItem], false],
    ['không phải mảng (chuỗi)', 'x', false],
    ['null', null, false],
    ['bỏ trống', MISSING, !required],
  ];
  if (min > 0) {
    cases.push([`${min} phần tử (tối thiểu)`, Array(min).fill(item), true]);
    cases.push([`${min - 1} phần tử (thiếu 1)`, Array(min - 1).fill(item), false]);
  }
  return cases;
}

const topicList = (max: number) => arrayCases(TOPIC_IDS[0], 'chu-de-khong-co', max);
const FUTURE = '2099-01-01T10:00:00Z';

// ===================== Thăm dò ý kiến =====================
const poll = { options: ['A', 'B'] };
checkField('pollInput', pollInput, poll, 'options', arrayCases('Lựa chọn', '', 6, { min: 2, required: true }));
checkField('pollInput', pollInput, poll, 'multiple', boolCases());
checkField('pollInput', pollInput, poll, 'durationHours', intCases(1, 720));
describe('pollInput: từng lựa chọn là chuỗi 1–100 ký tự (cắt khoảng trắng)', () => {
  const cases: Case[] = [['1 ký tự', 'a', true], ['100 ký tự', 'a'.repeat(100), true], ['101 ký tự', 'a'.repeat(101), false], ['rỗng', '', false], ['toàn khoảng trắng', '   ', false], ['số', 5, false]];
  for (const [label, value, valid] of cases) it(`lựa chọn ${label} → ${valid}`, () => expect(ok(pollInput, { options: ['A', value] })).toBe(valid));
  it('multiple mặc định là false', () => expect((pollInput.parse(poll) as { multiple: boolean }).multiple).toBe(false));
});
checkField('voteSchema', voteSchema, { options: [0] }, 'options', arrayCases(0, 6, 6, { required: true }));
describe('voteSchema: chỉ số lựa chọn là số nguyên 0–5', () => {
  for (const [value, valid] of [[0, true], [1, true], [5, true], [6, false], [-1, false], [1.5, false], ['0', false], [null, false]] as [unknown, boolean][]) {
    it(`chỉ số ${JSON.stringify(value)} → ${valid}`, () => expect(ok(voteSchema, { options: [value] })).toBe(valid));
  }
});

// ===================== Tài khoản & hồ sơ =====================
const reg = { name: 'An', username: 'an_01', email: 'an@test.vn', password: '123456', birthDate: '2000-01-15', gender: 'female' };
checkField('registerSchema', registerSchema, reg, 'gender', enumCases(GENDERS, { required: true }));
describe('registerSchema: ngày sinh bắt buộc, có thật, đủ 13 tuổi', () => {
  const cases: [string, unknown, boolean][] = [
    ['ngày hợp lệ', '2000-01-15', true],
    ['bỏ trống', undefined, false],
    ['chuỗi rỗng', '', false],
    ['ngày không có thật', '2001-02-29', false],
    ['ở tương lai', '2999-01-01', false],
    ['không phải chuỗi', 20000115, false],
  ];
  for (const [label, value, valid] of cases) it(`${label} → ${valid}`, () => expect(ok(registerSchema, { ...reg, birthDate: value })).toBe(valid));
});
describe('isOldEnough: tính tuổi theo ngày, không chỉ theo năm', () => {
  const now = new Date('2026-12-25T10:00:00Z');
  const cases: [string, boolean][] = [
    ['2013-12-25', true], // tròn 13 tuổi hôm nay
    ['2013-12-26', false], // còn 1 ngày nữa mới đủ
    ['2014-01-01', false],
    ['1990-06-01', true],
  ];
  for (const [birthDate, valid] of cases) it(`${birthDate} → ${valid}`, () => expect(isOldEnough(birthDate, now)).toBe(valid));
  it('MIN_AGE là 13', () => expect(MIN_AGE).toBe(13));
});
describe('mọi chủ đề quan tâm và mọi mục đích hợp lệ đều được nhận khi sửa hồ sơ', () => {
  for (const topic of TOPIC_IDS) it(`chủ đề "${topic}"`, () => expect(ok(updateProfileSchema, { interests: [topic] })).toBe(true));
  for (const purpose of PURPOSES) it(`mục đích "${purpose}"`, () => expect(ok(updateProfileSchema, { purposes: [purpose] })).toBe(true));
});

checkField('updateProfileSchema', updateProfileSchema, {}, 'avatarFrame', enumCases(AVATAR_FRAMES));
checkField('updateProfileSchema', updateProfileSchema, {}, 'relationship', enumCases([...RELATIONSHIP_STATUSES, '']));
checkField('updateProfileSchema', updateProfileSchema, {}, 'gender', enumCases(GENDERS));
checkField('updateProfileSchema', updateProfileSchema, {}, 'interests', arrayCases(TOPIC_IDS[0], 'khong-co', 8));
checkField('updateProfileSchema', updateProfileSchema, {}, 'purposes', arrayCases(PURPOSES[0], 'khong-co', 6));
checkField('updateProfileSchema', updateProfileSchema, {}, 'avatar', urlCases());
checkField('updateProfileSchema', updateProfileSchema, {}, 'coverImage', urlCases());

describe('updateProfileSchema.socialLinks: chỉ nhận http(s):// hoặc để trống, tối đa 300 ký tự', () => {
  const cases: Case[] = [
    ['https://', 'https://example.com/me', true],
    ['http://', 'http://example.com/me', true],
    ['để trống (= xoá liên kết)', '', true],
    ['khoảng trắng hai đầu (được cắt)', '  https://example.com/me  ', true],
    ['300 ký tự', `https://e.com/${'a'.repeat(286)}`, true],
    ['301 ký tự', `https://e.com/${'a'.repeat(287)}`, false],
    ['javascript:', 'javascript:alert(1)', false],
    ['thiếu giao thức', 'www.example.com', false],
    ['ftp://', 'ftp://example.com', false],
    ['có khoảng trắng ở giữa', 'https://example.com/a b', false],
    ['có dấu <', 'https://example.com/<script>', false],
    ['có dấu nháy kép', 'https://example.com/"x', false],
    ['chỉ có "https://"', 'https://', false],
    ['số', 5, false],
  ];
  for (const platform of SOCIAL_PLATFORMS) {
    for (const [label, value, valid] of cases) {
      it(`${platform}: ${label} → ${valid}`, () => expect(ok(updateProfileSchema, { socialLinks: { [platform]: value } })).toBe(valid));
    }
  }
  it('mạng xã hội không có trong danh sách bị bỏ qua (không lọt vào dữ liệu)', () => {
    const parsed = updateProfileSchema.parse({ socialLinks: { myspace: 'https://x.com' } }) as { socialLinks: Record<string, unknown> };
    expect(parsed.socialLinks.myspace).toBeUndefined();
  });
});

describe('isValidBirthDate: mọi ngày trong mọi tháng (năm nhuận 2000 và năm thường 2001)', () => {
  // Số ngày của tháng, tự tính độc lập (không dùng code đang được kiểm tra)
  const daysIn = (year: number, month: number) => {
    if (month === 2) return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28;
    return [4, 6, 9, 11].includes(month) ? 30 : 31;
  };
  const pad = (n: number) => String(n).padStart(2, '0');
  for (const year of [2000, 2001]) {
    for (let month = 1; month <= 12; month++) {
      for (const day of [0, 1, 28, 29, 30, 31, 32]) {
        const value = `${year}-${pad(month)}-${pad(day)}`;
        const valid = day >= 1 && day <= daysIn(year, month);
        it(`${value} → ${valid}`, () => expect(isValidBirthDate(value)).toBe(valid));
      }
    }
  }
  const others: Case[] = [
    ['chuỗi rỗng (= xoá ngày sinh)', '', true],
    ['1900-01-01 (mốc sớm nhất)', '1900-01-01', true],
    ['1899-12-31 (trước 1900)', '1899-12-31', false],
    ['1600-02-29 (năm nhuận nhưng trước 1900)', '1600-02-29', false],
    ['1900-02-29 (1900 không nhuận)', '1900-02-29', false],
    ['2024-02-29', '2024-02-29', true],
    ['ngày ở tương lai', '2999-01-01', false],
    ['tháng 00', '2000-00-10', false],
    ['tháng 13', '2000-13-10', false],
    ['thiếu số 0 ở đầu', '2000-1-1', false],
    ['dùng dấu /', '2000/01/01', false],
    ['kiểu ngày-tháng-năm', '01-01-2000', false],
    ['có khoảng trắng', ' 2000-01-01', false],
    ['kèm giờ', '2000-01-01T00:00:00Z', false],
    ['chữ', 'hôm qua', false],
  ];
  for (const [label, value, valid] of others) it(`${label} → ${valid}`, () => expect(isValidBirthDate(value as string)).toBe(valid));
  it('updateProfileSchema dùng đúng luật ngày sinh', () => {
    expect(ok(updateProfileSchema, { birthDate: '2000-02-29' })).toBe(true);
    expect(ok(updateProfileSchema, { birthDate: '2001-02-29' })).toBe(false);
    expect(ok(updateProfileSchema, { birthDate: 20000101 })).toBe(false);
  });
});

// ===================== Bài viết, bình luận, story, chat, reels =====================
checkField('createPostSchema', createPostSchema, {}, 'topics', topicList(3));
checkField('createPostSchema', createPostSchema, {}, 'video', urlCases());
checkField('createPostSchema', createPostSchema, {}, 'wallOwnerId', idCases({ required: false }));
checkField('createPostSchema', createPostSchema, {}, 'poll', [['thăm dò hợp lệ', poll, true], ['chỉ 1 lựa chọn', { options: ['A'] }, false], ['không phải object', 'A,B', false], ['bỏ trống', MISSING, true]]);
describe('createPostSchema.images: mỗi ảnh phải là đường dẫn an toàn', () => {
  for (const [label, value, valid] of urlCases().filter(([, v]) => v !== MISSING)) {
    it(`ảnh ${label} → ${valid}`, () => expect(ok(createPostSchema, { images: [value] })).toBe(valid));
  }
});
checkField('updatePostSchema', updatePostSchema, {}, 'topics', topicList(3));
checkField('updatePostSchema', updatePostSchema, {}, 'feeling', textCases(100));
checkField('updatePostSchema', updatePostSchema, {}, 'location', textCases(200));
checkField('updatePostSchema', updatePostSchema, {}, 'video', urlCases());
checkField('pinCommentSchema', pinCommentSchema, { commentId: ID }, 'commentId', idCases());
checkField('updateCommentSchema', updateCommentSchema, { content: 'x' }, 'content', textCases(3000, { required: true }));
checkField('reactStorySchema', reactStorySchema, { emoji: STORY_EMOJIS[0] }, 'emoji', enumCases(STORY_EMOJIS, { required: true }));
checkField('createStorySchema', createStorySchema, { type: 'image' }, 'mediaUrl', urlCases());
checkField('setThemeSchema', setThemeSchema, { color: CHAT_THEME_COLORS[0] }, 'color', enumCases(CHAT_THEME_COLORS, { required: true }));
const reel = { video: '/uploads/v.mp4' };
checkField('createReelSchema', createReelSchema, reel, 'video', urlCases({ required: true, allowEmpty: false }));
checkField('createReelSchema', createReelSchema, reel, 'caption', textCases(300));
checkField('createReelSchema', createReelSchema, reel, 'privacy', enumCases(['public', 'friends']));

// ===================== Trang (fanpage) =====================
const page = { name: 'Trang' };
checkField('createPageSchema', createPageSchema, page, 'name', textCases(80, { min: 2, required: true }));
checkField('createPageSchema', createPageSchema, page, 'category', enumCases(PAGE_CATEGORIES));
checkField('createPageSchema', createPageSchema, page, 'description', textCases(1000));
checkField('createPageSchema', createPageSchema, page, 'address', textCases(200));
checkField('createPageSchema', createPageSchema, page, 'hours', textCases(200));
checkField('createPageSchema', createPageSchema, page, 'avatar', urlCases());
checkField('createPageSchema', createPageSchema, page, 'cover', urlCases());
checkField('createPageSchema', createPageSchema, page, 'topics', topicList(3));
const websiteCases: Case[] = [
  ['https://', 'https://shop.vn', true], ['http://', 'http://shop.vn', true], ['HTTPS viết hoa', 'HTTPS://SHOP.VN', true], ['để trống', '', true],
  ['thiếu giao thức', 'shop.vn', false], ['javascript:', 'javascript:alert(1)', false], ['ftp://', 'ftp://shop.vn', false],
  ['300 ký tự', `https://${'a'.repeat(292)}`, true], ['301 ký tự', `https://${'a'.repeat(293)}`, false], ['bỏ trống', MISSING, true], ['số', 1, false],
];
checkField('createPageSchema', createPageSchema, page, 'website', websiteCases);
checkField('createPageSchema', createPageSchema, page, 'phone', [
  ['số di động', '0912345678', true], ['có mã quốc gia', '+84 912 345 678', true], ['có ngoặc và gạch', '(028) 3822-1234', true], ['6 ký tự', '123456', true],
  ['5 ký tự', '12345', false], ['có chữ', 'abc123456', false], ['31 ký tự', '1'.repeat(31), false], ['để trống', '', true], ['bỏ trống', MISSING, true], ['số (không phải chuỗi)', 912345678, false],
]);
checkField('createPageSchema', createPageSchema, page, 'email', [
  ['email hợp lệ', 'lienhe@shop.vn', true], ['khoảng trắng hai đầu (được cắt)', ' lienhe@shop.vn ', true], ['để trống', '', true],
  ['không có @', 'lienhe.shop.vn', false], ['thiếu tên miền', 'lienhe@', false], ['201 ký tự', `${'a'.repeat(193)}@shop.vn`, false], ['bỏ trống', MISSING, true],
]);
describe('createPageSchema.cta (nút kêu gọi hành động)', () => {
  for (const label of PAGE_CTA_LABELS) it(`nhãn "${label}" + link https → hợp lệ`, () => expect(ok(createPageSchema, { ...page, cta: { label, url: 'https://shop.vn' } })).toBe(true));
  const cases: Case[] = [
    ['null (= gỡ nút)', null, true],
    ['link rỗng', { label: 'shop', url: '' }, false],
    ['link thiếu giao thức', { label: 'shop', url: 'shop.vn' }, false],
    ['link javascript:', { label: 'shop', url: 'javascript:alert(1)' }, false],
    ['nhãn không có trong danh sách', { label: 'buy', url: 'https://shop.vn' }, false],
    ['thiếu link', { label: 'shop' }, false],
    ['thiếu nhãn', { url: 'https://shop.vn' }, false],
    ['chuỗi', 'shop', false],
  ];
  for (const [label, value, valid] of cases) it(`${label} → ${valid}`, () => expect(ok(createPageSchema, { ...page, cta: value })).toBe(valid));
  it('mặc định: thể loại "other", mô tả rỗng', () => expect(createPageSchema.parse(page)).toMatchObject({ category: 'other', description: '' }));
});
checkField('updatePageSchema', updatePageSchema, {}, 'name', textCases(80, { min: 2 }));
checkField('updatePageSchema', updatePageSchema, {}, 'category', enumCases(PAGE_CATEGORIES));
checkField('updatePageSchema', updatePageSchema, {}, 'website', websiteCases);
checkField('updatePageSchema', updatePageSchema, {}, 'description', textCases(1000));
checkField('pageAdminSchema', pageAdminSchema, { userId: ID }, 'userId', idCases());
checkField('createPagePostSchema', createPagePostSchema, {}, 'content', textCases(10000));
checkField('createPagePostSchema', createPagePostSchema, {}, 'images', arrayCases('/u/a.png', 'javascript:x', 20));
checkField('createPagePostSchema', createPagePostSchema, {}, 'video', urlCases());

// ===================== Nhóm =====================
const group = { name: 'Nhóm' };
checkField('createGroupSchema', createGroupSchema, group, 'name', textCases(80, { min: 2, required: true }));
checkField('createGroupSchema', createGroupSchema, group, 'description', textCases(1000));
checkField('createGroupSchema', createGroupSchema, group, 'privacy', enumCases(['public', 'private']));
checkField('createGroupSchema', createGroupSchema, group, 'rules', arrayCases('Tôn trọng nhau', '', 10));
checkField('createGroupSchema', createGroupSchema, group, 'joinQuestions', arrayCases('Bạn là ai?', '', 3));
checkField('createGroupSchema', createGroupSchema, group, 'postApproval', boolCases());
checkField('createGroupSchema', createGroupSchema, group, 'avatar', urlCases());
checkField('createGroupSchema', createGroupSchema, group, 'cover', urlCases());
checkField('createGroupSchema', createGroupSchema, group, 'topics', topicList(3));
describe('createGroupSchema: độ dài từng nội quy (1–300) và câu hỏi (1–150)', () => {
  for (const [len, valid] of [[1, true], [300, true], [301, false]] as const) it(`nội quy ${len} ký tự → ${valid}`, () => expect(ok(createGroupSchema, { ...group, rules: ['r'.repeat(len)] })).toBe(valid));
  for (const [len, valid] of [[1, true], [150, true], [151, false]] as const) it(`câu hỏi ${len} ký tự → ${valid}`, () => expect(ok(createGroupSchema, { ...group, joinQuestions: ['q'.repeat(len)] })).toBe(valid));
  it('nội quy toàn khoảng trắng → từ chối', () => expect(ok(createGroupSchema, { ...group, rules: ['   '] })).toBe(false));
  it('mặc định: công khai, không duyệt bài, chưa có nội quy / câu hỏi', () => {
    expect(createGroupSchema.parse(group)).toMatchObject({ privacy: 'public', postApproval: false, rules: [], joinQuestions: [], description: '' });
  });
});
checkField('updateGroupSchema', updateGroupSchema, {}, 'name', textCases(80, { min: 2 }));
checkField('updateGroupSchema', updateGroupSchema, {}, 'privacy', enumCases(['public', 'private']));
checkField('updateGroupSchema', updateGroupSchema, {}, 'postApproval', boolCases());
checkField('updateGroupSchema', updateGroupSchema, {}, 'rules', arrayCases('Luật', '', 10));
it('updateGroupSchema KHÔNG tự điền giá trị mặc định (không ghi đè trường không gửi)', () => expect(updateGroupSchema.parse({})).toEqual({}));
checkField('joinGroupSchema', joinGroupSchema, {}, 'answers', arrayCases('Trả lời', 5, 3));
checkField('setMemberRoleSchema', setMemberRoleSchema, { role: 'member' }, 'role', enumCases(['admin', 'member'], { required: true }));
checkField('transferGroupSchema', transferGroupSchema, { userId: ID }, 'userId', idCases());
checkField('createGroupPostSchema', createGroupPostSchema, {}, 'announcement', boolCases());
checkField('createGroupPostSchema', createGroupPostSchema, {}, 'content', textCases(10000));
checkField('createGroupPostSchema', createGroupPostSchema, {}, 'feeling', textCases(100));
checkField('createGroupPostSchema', createGroupPostSchema, {}, 'location', textCases(200));
checkField('createGroupPostSchema', createGroupPostSchema, {}, 'video', urlCases());
checkField('reportGroupPostSchema', reportGroupPostSchema, {}, 'reason', textCases(300));
checkField('resolveReportSchema', resolveReportSchema, { action: 'dismiss' }, 'action', enumCases(['dismiss', 'remove'], { required: true }));

// ===================== Sự kiện, đánh giá =====================
const event = { title: 'Họp mặt', startsAt: FUTURE };
checkField('createEventSchema', createEventSchema, event, 'title', textCases(100, { min: 2, required: true }));
checkField('createEventSchema', createEventSchema, event, 'description', textCases(2000));
checkField('createEventSchema', createEventSchema, event, 'location', textCases(200));
const datetimeCases = (required: boolean): Case[] => [
  ['giờ UTC (Z)', '2099-01-01T10:00:00Z', true],
  ['có múi giờ +07:00', '2099-01-01T10:00:00+07:00', true],
  ['có phần nghìn giây', '2099-01-01T10:00:00.000Z', true],
  ['chỉ có ngày', '2099-01-01', false],
  ['thiếu chữ T', '2099-01-01 10:00:00Z', false],
  ['chữ', 'ngày mai', false],
  ['số (timestamp)', 4070908800000, false],
  ['chuỗi rỗng', '', false],
  ['bỏ trống', MISSING, !required],
];
checkField('createEventSchema', createEventSchema, event, 'startsAt', datetimeCases(true));
checkField('createEventSchema', createEventSchema, event, 'endsAt', datetimeCases(false));
checkField('rsvpSchema', rsvpSchema, { status: 'going' }, 'status', enumCases(['going', 'interested', 'none'], { required: true }));
checkField('reviewSchema', reviewSchema, { rating: 5 }, 'rating', intCases(1, 5, { required: true }));
checkField('reviewSchema', reviewSchema, { rating: 5 }, 'text', textCases(1000));

// ===================== Báo cáo vi phạm & quản trị =====================
const report = { targetType: 'post', targetId: ID, reason: 'spam' };
checkField('createReportSchema', createReportSchema, report, 'targetType', enumCases(REPORT_TARGETS, { required: true }));
checkField('createReportSchema', createReportSchema, report, 'targetId', idCases());
checkField('createReportSchema', createReportSchema, report, 'reason', enumCases(REPORT_REASONS, { required: true }));
checkField('createReportSchema', createReportSchema, report, 'description', textCases(1000));
checkField('banUserSchema', banUserSchema, { banned: true }, 'banned', boolCases({ required: true }));
checkField('banUserSchema', banUserSchema, { banned: true }, 'reason', textCases(500));
checkField('setUserRoleSchema', setUserRoleSchema, { role: 'user' }, 'role', enumCases(['user', 'admin'], { required: true }));
checkField('handleReportSchema', handleReportSchema, { status: 'resolved' }, 'status', enumCases(['resolved', 'dismissed'], { required: true }));
checkField('handleReportSchema', handleReportSchema, { status: 'resolved' }, 'note', textCases(500));
checkField('handleReportSchema', handleReportSchema, { status: 'resolved' }, 'removeContent', boolCases());
const announcement = { title: 'Bảo trì', message: 'Hệ thống bảo trì lúc 22h' };
checkField('announcementSchema', announcementSchema, announcement, 'title', textCases(100, { min: 1, required: true }));
checkField('announcementSchema', announcementSchema, announcement, 'message', textCases(1000, { min: 1, required: true }));
checkField('announcementSchema', announcementSchema, announcement, 'type', enumCases(['info', 'warning', 'alert']));

// ===================== Tín hiệu hành vi =====================
const signal = { postId: ID, type: 'view' };
checkField('signalsSchema', signalsSchema, { events: [signal] }, 'events', arrayCases(signal, { postId: 'x', type: 'view' }, 50, { min: 1, required: true }));
describe('signalsSchema: từng tín hiệu', () => {
  for (const type of SIGNAL_TYPES) it(`loại "${type}" → hợp lệ`, () => expect(ok(signalsSchema, { events: [{ postId: ID, type }] })).toBe(true));
  const cases: Case[] = [
    ['ms = 0', { ...signal, ms: 0 }, true], ['ms = 600000 (10 phút)', { ...signal, ms: 600000 }, true], ['ms = 600001', { ...signal, ms: 600001 }, false],
    ['ms âm', { ...signal, ms: -1 }, false], ['ms lẻ', { ...signal, ms: 1.5 }, false], ['loại lạ', { ...signal, type: 'like' }, false],
    ['thiếu postId', { type: 'view' }, false], ['postId sai', { postId: '123', type: 'view' }, false], ['thiếu loại', { postId: ID }, false],
  ];
  for (const [label, value, valid] of cases) it(`${label} → ${valid}`, () => expect(ok(signalsSchema, { events: [value] })).toBe(valid));
});
