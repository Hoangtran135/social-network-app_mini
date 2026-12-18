import { describe, it, expect, vi, afterEach } from 'vitest';
import { escapeRegex, containsRegex } from '../../server/utils/regex';
import { extractHashtags, normalizeTag, MAX_HASHTAGS } from '../../server/utils/hashtags';
import { splitHashtags, parseTagQuery } from '../../src/utils/hashtag';
import { classifyText, topicsFor, TOPIC_LIST, NEED_ACCENTS } from '../../server/utils/topics';
import { buildPoll } from '../../server/utils/polls';
import { pollInput } from '../../server/validation';

// Ma trận cho các hàm thuần (không cần database) của server:
//  1. escapeRegex / containsRegex — ô tìm kiếm: gõ ký tự đặc biệt hay chữ tiếng Việt kiểu nào cũng tìm đúng.
//  2. Hashtag — server (extractHashtags) và giao diện (splitHashtags) phải tách GIỐNG HỆT nhau.
//  3. classifyText — tự gán chủ đề: từng từ khoá, gõ có dấu / không dấu, các câu dễ nhầm.
//  4. buildPoll — dựng thăm dò ý kiến để lưu vào database.

/** Bỏ dấu + chữ thường, giống hàm fold trong server/utils/topics.ts ("Làm đẹp" → "lam dep"). */
const fold = (text: string) => text.normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
/** Đổi chữ sang dạng "tổ hợp" (chữ cái + dấu rời), như một số bộ gõ tạo ra. */
const nfd = (text: string) => text.normalize('NFD');

// ───────────────────────── 1. escapeRegex / containsRegex ─────────────────────────

const SPECIAL_CHARS = ['.', '*', '+', '?', '^', '$', '{', '}', '(', ')', '|', '[', ']', '\\'];

describe('escapeRegex — mỗi ký tự đặc biệt của regex được hiểu đúng là chữ', () => {
  describe.each(SPECIAL_CHARS)('ký tự %s', (ch) => {
    it.each([
      ['đứng một mình', ch],
      ['ở đầu', `${ch}abc`],
      ['ở giữa', `ab${ch}cd`],
      ['ở cuối', `abc${ch}`],
      ['lặp 3 lần', ch.repeat(3)],
    ])('%s → regex khớp đúng chuỗi đó', (_label, input) => {
      expect(new RegExp(`^${escapeRegex(input)}$`).test(input)).toBe(true);
    });

    it('thay ký tự đó bằng chữ khác → không khớp nữa', () => {
      expect(new RegExp(`^${escapeRegex(`ab${ch}cd`)}$`).test('abXcd')).toBe(false);
    });
  });

  it('chữ thường, số, tiếng Việt, gạch ngang, gạch chéo được giữ nguyên', () => {
    expect(escapeRegex('Hà Nội 2026 a-b/c @me')).toBe('Hà Nội 2026 a-b/c @me');
  });
});

describe('containsRegex — người dùng không thể chèn regex vào ô tìm kiếm', () => {
  const ATTACKS = ['.*', '.+', '(a+)+$', '[a-z]', '^admin', 'a{1,9999}', '\\d+', '(?=x)', 'a|b', '\\'];
  it.each(ATTACKS)('"%s" chỉ khớp khi nội dung chứa đúng chuỗi đó', (attack) => {
    expect(containsRegex(attack).test('nội dung bình thường 123 abc')).toBe(false);
    expect(containsRegex(attack).test(`trước ${attack} sau`)).toBe(true);
  });

  it('chuỗi kiểu ReDoS "(a+)+$" chạy tức thì trên chuỗi dài (không treo máy chủ)', () => {
    const started = Date.now();
    containsRegex('(a+)+$').test(`${'a'.repeat(5000)}!`);
    expect(Date.now() - started).toBeLessThan(200);
  });
});

describe('containsRegex — chữ tiếng Việt gõ kiểu nào cũng tìm ra', () => {
  const WORDS = ['Hà Nội', 'Việt Nam', 'Đà Lạt', 'phở bò', 'Nguyễn Văn A', 'ứng dụng', 'Huế', 'cà phê sữa đá', 'Quảng Ngãi', 'thuỷ thủ'];
  describe.each(WORDS)('từ "%s"', (word) => {
    const content = `Hôm qua mình ở ${word} cả ngày`.normalize('NFC'); // nội dung đã lưu luôn ở dạng NFC
    it.each([
      ['gõ dựng sẵn (NFC)', word.normalize('NFC')],
      ['gõ tổ hợp (NFD)', nfd(word)],
      ['gõ CHỮ HOA', word.toUpperCase()],
      ['gõ chữ thường', word.toLowerCase()],
    ])('%s → khớp', (_label, query) => {
      expect(containsRegex(query).test(content)).toBe(true);
    });

    it('regex tạo ra luôn ở dạng NFC (giống dữ liệu đã lưu)', () => {
      expect(containsRegex(nfd(word)).source).toBe(escapeRegex(word.normalize('NFC')));
    });
  });
});

// ───────────────────────── 2. Hashtag: server ↔ giao diện ─────────────────────────

/** Các tag mà giao diện hiển thị thành liên kết (bỏ trùng, giữ thứ tự). */
const clientTags = (text: string) => [...new Set(splitHashtags(text).flatMap((part) => (part.type === 'tag' ? [part.tag] : [])))];
/** Ghép các đoạn giao diện tách ra thành chuỗi ban đầu. */
const joinParts = (text: string) => splitHashtags(text).map((part) => (part.type === 'tag' ? part.label : part.text)).join('');

const HASHTAG_SAMPLES: [label: string, text: string][] = [
  ['một tag', '#vui'],
  ['tag giữa câu', 'Hôm nay #vui quá'],
  ['tag tiếng Việt có dấu', '#Việt #Nam'],
  ['tag viết hoa có dấu', '#DuLịch Đà Lạt'],
  ['# dính sau chữ (không tính)', 'abc#def'],
  ['# trong đường dẫn (không tính)', 'xem a.com/#top nhé'],
  ['mã HTML &#123; (không tính)', 'ký tự &#123; lạ'],
  ['## liền nhau', '##double'],
  ['trong ngoặc', '(#ngoặc)'],
  ['trong ngoặc kép', '"#trích"'],
  ['sau emoji', '😀#emoji'],
  ['có gạch dưới', '#tag_có_gạch'],
  ['toàn số', '#2026'],
  ['một ký tự', '#a'],
  ['đúng 50 ký tự', `#${'a'.repeat(50)}`],
  ['51 ký tự (cắt còn 50)', `#${'b'.repeat(51)}`],
  ['trùng khác hoa thường', '#hoa #HOA #Hoa'],
  ['cuối câu có dấu chấm', 'cuối câu #kết.'],
  ['ngăn bằng dấu phẩy, chấm phẩy', '#a,#b;#c'],
  ['sau xuống dòng', 'dòng 1\n#dòng2'],
  ['sau tab', '\t#tab'],
  ['chỉ có #', '#'],
  ['# rồi dấu cách', '# cách'],
  ['# rồi gạch ngang', '#-gạch'],
  ['sau email', 'email@test.com #mail'],
  ['C# (không tính)', 'C# là ngôn ngữ'],
  ['# ở cuối số', 'giá 100#'],
  ['chữ đ', '#đ #Đường'],
  ['chữ Ứ hoa', '#ỨngDụng'],
  ['nhiều khoảng trắng', 'nhiều   #khoảng   #trắng'],
  ['chữ Nhật', '#日本'],
  ['chữ Hàn', '#한국'],
  ['chữ Hy Lạp', '#Ελλάδα'],
  ['chữ Nga', '#русский'],
  ['gạch chéo trước #', 'a/#b'],
  ['tag tổ hợp (NFD)', nfd('#Việt #Hà_Nội')],
  ['câu tổ hợp (NFD) lẫn dựng sẵn', `${nfd('Hôm nay')} #vui ${nfd('#đẹp_trời')}`],
  ['35 tag (server giữ tối đa 30)', Array.from({ length: 35 }, (_, i) => `#t${i}`).join(' ')],
  ['30 tag trùng nhau + 1 tag mới', `${'#lap '.repeat(30)}#moi`],
  ['chuỗi rỗng', ''],
];

describe('Hashtag — server và giao diện tách giống hệt nhau', () => {
  describe.each(HASHTAG_SAMPLES)('%s', (_label, text) => {
    it('cùng danh sách tag (bỏ trùng, giữ thứ tự, tối đa 30)', () => {
      expect(extractHashtags(text)).toEqual(clientTags(text).slice(0, MAX_HASHTAGS));
    });

    it('giao diện tách ra rồi ghép lại = nội dung gốc (không mất / thừa chữ)', () => {
      expect(joinParts(text)).toBe(text.normalize('NFC'));
    });

    it('mỗi tag tách ra đều mở được trang hashtag (normalizeTag / parseTagQuery giữ nguyên)', () => {
      for (const tag of extractHashtags(text)) {
        expect(normalizeTag(tag)).toBe(tag);
        expect(normalizeTag(`#${tag}`)).toBe(tag);
        expect(parseTagQuery(`#${tag}`)).toBe(tag);
      }
    });
  });

  it('gõ dựng sẵn hay tổ hợp đều ra cùng một tag', () => {
    expect(extractHashtags(nfd('#Việt'))).toEqual(['việt']);
    expect(extractHashtags('#Việt')).toEqual(['việt']);
  });
});

describe('Ô tìm kiếm "#tag": giao diện (parseTagQuery) và server (normalizeTag) hiểu giống nhau', () => {
  const QUERIES = ['vui', 'VUI', ' vui ', 'việt', nfd('việt'), 'a b', '', '#', 'a'.repeat(50), 'a'.repeat(51), 'tag_1', 'tag-1', '日本', '😀', '#vui', 'Đà_Lạt'];
  it.each(QUERIES.map((q) => [JSON.stringify(q), q]))('"#" + %s', (_label, q) => {
    expect(parseTagQuery(`#${q}`)).toBe(normalizeTag(`#${q}`));
  });
});

// ───────────────────────── 3. Tự gán chủ đề (classifyText) ─────────────────────────

const ALL_KEYWORDS = TOPIC_LIST.flatMap((topic) => topic.keywords.map((keyword) => ({ topic: topic.id, keyword })));
const isPhrase = (keyword: string) => keyword.includes(' ');
const hasAccents = (keyword: string) => fold(keyword) !== keyword;
/** Từ khoá được nhận khi người dùng gõ không dấu: từ vốn không dấu, hoặc cụm nhiều từ (trừ các cụm dễ nhầm). */
const worksWithoutAccents = (keyword: string) => !hasAccents(keyword) || (isPhrase(keyword) && !NEED_ACCENTS.has(keyword));
const ALL = TOPIC_LIST.length; // xin hết các chủ đề có điểm (không giới hạn 2) để kiểm tra "có chứa"

describe('Danh sách từ khoá được viết đúng quy ước', () => {
  it.each(TOPIC_LIST.map((t) => [t.id, t.keywords]))('chủ đề %s: chữ thường, dạng NFC, không thừa dấu cách, không trùng', (_id, keywords) => {
    for (const keyword of keywords) {
      expect(keyword).toBe(keyword.toLowerCase());
      expect(keyword).toBe(keyword.normalize('NFC'));
      expect(keyword).toBe(keyword.trim().replace(/\s+/g, ' '));
    }
    expect(new Set(keywords).size).toBe(keywords.length);
  });

  it.each([...NEED_ACCENTS])('cụm "%s" (bắt buộc gõ đúng dấu) có thật trong danh sách và là cụm có dấu', (keyword) => {
    expect(ALL_KEYWORDS.some((k) => k.keyword === keyword)).toBe(true);
    expect(isPhrase(keyword) && hasAccents(keyword)).toBe(true);
  });

  it('id chủ đề là chữ thường không dấu nối bằng gạch ngang, không trùng nhau', () => {
    for (const topic of TOPIC_LIST) expect(topic.id).toMatch(/^[a-z]+(-[a-z]+)*$/);
    expect(new Set(TOPIC_LIST.map((t) => t.id)).size).toBe(TOPIC_LIST.length);
  });
});

describe('classifyText — bài viết CÓ DẤU: mỗi từ khoá kéo đúng chủ đề của nó', () => {
  it.each(ALL_KEYWORDS.map(({ topic, keyword }) => [keyword, topic]))('"Hôm nay %s nhé" → %s', (keyword, topic) => {
    expect(classifyText(`Hôm nay ${keyword} nhé`, ALL)).toContain(topic);
  });
});

describe('classifyText — bài viết gõ KHÔNG DẤU: cụm từ và từ vốn không dấu vẫn được nhận', () => {
  const rows = ALL_KEYWORDS.filter(({ keyword }) => worksWithoutAccents(keyword)).map(({ topic, keyword }) => [fold(keyword), topic]);
  it.each(rows)('"hom nay %s nhe" → %s', (folded, topic) => {
    expect(classifyText(`hom nay ${folded} nhe`, ALL)).toContain(topic);
  });
});

describe('classifyText — gõ không dấu: từ đơn có dấu và cụm dễ nhầm KHÔNG được tự nhận', () => {
  const rows = ALL_KEYWORDS.filter(({ keyword }) => !worksWithoutAccents(keyword)).map(({ topic, keyword }) => [fold(keyword), keyword, topic]);
  it.each(rows)('"hom nay %s nhe" (từ khoá "%s") → không phải %s', (folded, _keyword, topic) => {
    expect(classifyText(`hom nay ${folded} nhe`, ALL)).not.toContain(topic);
  });
});

describe('classifyText — các câu thông dụng không bị gán nhầm chủ đề', () => {
  it.each([
    ['co van de gi khong', 'khoi-nghiep'],
    ['thu y kien moi nguoi', 'thu-cung'],
    ['hat cho em nghe', 'thu-cung'],
    ['thay on thi mua', 'hoc-tap'],
    ['nuoi cho lon', 'thu-cung'],
    ['doi hinh dai dien moi', 'game'],
    ['cho toi hoi chut', 'thu-cung'],
    ['o trong nha ca ngay', 'lam-vuon'],
    ['Có vấn đề gì không', 'khoi-nghiep'],
    ['Hát cho em nghe', 'thu-cung'],
    ['Thấy ổn thì mua', 'hoc-tap'],
    ['Đổi hình đại diện mới', 'game'],
    ['Cho tôi hỏi chút', 'thu-cung'],
    ['Ở trong nhà cả ngày', 'lam-vuon'],
    ['Bàn phím này gõ sướng', 'phim-anh'],
    ['Hôm nay trời đẹp', 'du-lich'],
  ])('"%s" → không phải %s', (text, topic) => {
    expect(classifyText(text, ALL)).not.toContain(topic);
  });

  it.each([
    ['di du lich da lat vui qua', 'du-lich'],
    ['hom nay nau an mon moi', 'am-thuc'],
    ['lam dep moi ngay', 'lam-dep'],
    ['tap gym buoi sang', 'the-thao'],
    ['doc sach cuoi tuan', 'sach'],
    ['lap trinh typescript', 'cong-nghe'],
  ])('gõ không dấu "%s" → %s', (text, topic) => {
    expect(classifyText(text)).toEqual([topic]);
  });
});

describe('classifyText — #hashtag trùng tên chủ đề (+4 điểm), viết kiểu nào cũng nhận', () => {
  const rows = TOPIC_LIST.flatMap((t) => [
    [`#${t.id.replace(/-/g, '')}`, t.id],
    [`#${t.id.replace(/-/g, '').toUpperCase()}`, t.id],
    [`#${t.label.replace(/ /g, '')}`, t.id],
  ]);
  it.each(rows)('"Vui quá %s" → %s đứng đầu', (tag, topic) => {
    expect(classifyText(`Vui quá ${tag}`)[0]).toBe(topic);
  });
});

describe('topicsFor — người đăng chọn thì dùng, không chọn thì tự gán', () => {
  it.each([
    ['chọn 1 chủ đề', 'Mèo nhà mình', ['game'], ['game']],
    ['chọn trùng → bỏ trùng', 'Mèo nhà mình', ['game', 'game', 'sach'], ['game', 'sach']],
    ['không chọn → tự gán', 'Mèo nhà mình', [], ['thu-cung']],
    ['không truyền danh sách → tự gán', 'Mèo nhà mình', undefined, ['thu-cung']],
    ['không có nội dung, không chọn → rỗng', undefined, undefined, []],
  ])('%s', (_label, content, chosen, expected) => {
    expect(topicsFor(content, chosen)).toEqual(expected);
  });
});

// ───────────────────────── 4. buildPoll ─────────────────────────

describe('buildPoll — dựng thăm dò ý kiến để lưu', () => {
  afterEach(() => vi.useRealTimers());

  it('bài không có thăm dò → undefined', () => {
    expect(buildPoll(undefined)).toBeUndefined();
  });

  it.each([2, 3, 4, 5, 6])('%i lựa chọn → giữ nguyên chữ và thứ tự, mỗi lựa chọn bắt đầu với 0 phiếu', (count) => {
    const options = Array.from({ length: count }, (_, i) => `Lựa chọn ${i + 1}`);
    const poll = buildPoll({ options, multiple: false });
    expect(poll?.options).toEqual(options.map((text) => ({ text, votes: [] })));
  });

  it.each([true, false])('multiple = %s được giữ nguyên', (multiple) => {
    expect(buildPoll({ options: ['A', 'B'], multiple })?.multiple).toBe(multiple);
  });

  it.each([1, 6, 24, 72, 168, 720])('hạn %i giờ → endsAt = lúc đăng + đúng số giờ đó', (hours) => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date('2026-06-01T08:00:00Z'));
    const poll = buildPoll({ options: ['A', 'B'], multiple: false, durationHours: hours });
    expect(poll?.endsAt?.getTime()).toBe(new Date('2026-06-01T08:00:00Z').getTime() + hours * 3_600_000);
  });

  it.each([undefined, 0])('durationHours = %s → không có hạn', (hours) => {
    expect(buildPoll({ options: ['A', 'B'], multiple: false, durationHours: hours })?.endsAt).toBeUndefined();
  });

  it('dữ liệu qua pollInput (zod) rồi buildPoll → đúng cấu trúc lưu (lựa chọn đã cắt khoảng trắng)', () => {
    const parsed = pollInput.parse({ options: ['  Có  ', 'Không'] });
    expect(buildPoll(parsed)).toEqual({ options: [{ text: 'Có', votes: [] }, { text: 'Không', votes: [] }], multiple: false, endsAt: undefined });
  });
});
