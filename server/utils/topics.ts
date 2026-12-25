// Danh sách chủ đề (nhãn) của bài viết và bộ tự động gán nhãn theo nội dung.
// Dùng cho: gán nhãn bài viết, sở thích người dùng tự chọn, gợi ý bài viết / bạn bè theo điểm chung. (Danh sách ở phía giao diện: src/utils/topics.ts — có test kiểm tra hai bên khớp nhau.)

interface TopicDef {
  id: string;
  label: string;
  /** Từ khoá nhận diện (tiếng Việt có dấu hoặc không dấu, chữ thường). Cụm nhiều từ được tính điểm cao hơn từ đơn. */
  keywords: string[];
}

export const TOPIC_LIST: TopicDef[] = [
  { id: 'du-lich', label: 'Du lịch', keywords: ['du lịch', 'chuyến đi', 'phượt', 'khách sạn', 'homestay', 'bãi biển', 'săn mây', 'balo', 'lịch trình', 'check-in', 'tour', 'resort', 'biển', 'núi'] },
  { id: 'am-thuc', label: 'Ẩm thực', keywords: ['ẩm thực', 'món ăn', 'nấu ăn', 'công thức', 'quán ăn', 'phở', 'bún', 'bánh', 'cà phê', 'trà sữa', 'ngon', 'đặc sản', 'nhà hàng', 'bữa tối', 'bữa sáng', 'bếp'] },
  { id: 'cong-nghe', label: 'Công nghệ', keywords: ['công nghệ', 'lập trình', 'code', 'laptop', 'điện thoại', 'ssd', 'phần mềm', 'typescript', 'react', 'bàn phím', 'cấu hình', 'chatgpt', 'máy tính', 'app'] },
  { id: 'am-nhac', label: 'Âm nhạc', keywords: ['âm nhạc', 'bài hát', 'guitar', 'piano', 'live show', 'concert', 'playlist', 'ca sĩ', 'nhạc', 'album', 'đàn', 'hát'] },
  { id: 'the-thao', label: 'Thể thao', keywords: ['thể thao', 'chạy bộ', 'bóng đá', 'gym', 'yoga', 'đạp xe', 'tập luyện', 'marathon', 'bơi', 'cầu lông', 'pace', 'thể hình'] },
  { id: 'sach', label: 'Sách', keywords: ['sách', 'đọc sách', 'tiểu thuyết', 'tác giả', 'thư viện', 'review sách', 'truyện', 'trích dẫn'] },
  { id: 'phim-anh', label: 'Phim ảnh', keywords: ['phim', 'rạp', 'diễn viên', 'netflix', 'series', 'điện ảnh', 'kịch bản', 'trailer', 'bom tấn', 'xem phim'] },
  { id: 'nhiep-anh', label: 'Nhiếp ảnh', keywords: ['nhiếp ảnh', 'chụp ảnh', 'máy ảnh', 'ống kính', 'khẩu độ', 'giờ vàng', 'phông', 'film', 'portrait', 'macro', 'ảnh phố', 'preset'] },
  { id: 'hoc-tap', label: 'Học tập', keywords: ['học tập', 'ôn thi', 'thi cuối kỳ', 'ielts', 'khoá học', 'tài liệu', 'đại học', 'sinh viên', 'bài tập', 'môn học', 'học bổng', 'tiếng anh', 'du học'] },
  { id: 'thu-cung', label: 'Thú cưng', keywords: ['thú cưng', 'chó', 'mèo', 'cún', 'boss', 'thú y', 'hạt cho', 'nuôi mèo', 'nuôi chó', 'pet'] },
  { id: 'game', label: 'Game', keywords: ['game', 'rank', 'leo rank', 'esports', 'liên minh', 'steam', 'đồ hoạ', 'chơi game', 'gamer', 'pc gaming', 'đội hình'] },
  { id: 'khoi-nghiep', label: 'Khởi nghiệp', keywords: ['khởi nghiệp', 'startup', 'kinh doanh', 'khách hàng', 'doanh thu', 'marketing', 'dòng tiền', 'đầu tư', 'cố vấn', 'thương hiệu', 'bán hàng', 'tài chính'] },
  { id: 'lam-vuon', label: 'Làm vườn', keywords: ['làm vườn', 'trồng', 'cây', 'hoa hồng', 'sen đá', 'rau', 'chậu', 'tưới', 'sân thượng', 'vườn', 'hạt giống', 'bón'] },
  { id: 'lam-dep', label: 'Làm đẹp', keywords: ['làm đẹp', 'skincare', 'chăm da', 'son', 'trang điểm', 'makeup', 'kem chống nắng', 'kiểu tóc', 'tóc', 'dưỡng ẩm', 'mỹ phẩm', 'spa'] },
  { id: 'gia-dinh', label: 'Gia đình', keywords: ['gia đình', 'ba mẹ', 'bố mẹ', 'con gái', 'con trai', 'mẹ bỉm', 'bé nhà', 'về quê', 'sinh nhật ba', 'bà ngoại', 'em bé', 'cả nhà'] },
];

export const TOPIC_IDS = TOPIC_LIST.map((t) => t.id) as [string, ...string[]];
export function topicLabel(id: string) {
  return TOPIC_LIST.find((t) => t.id === id)?.label ?? id;
}

/** "du lịch" (nhãn chữ thường, dùng trong dữ liệu mẫu) → "du-lich". */
export function topicIdByLabel(label: string) {
  return TOPIC_LIST.find((t) => t.label.toLowerCase() === label.toLowerCase())?.id;
}

/** Bỏ dấu + chữ thường ("Làm đẹp" → "lam dep"). */
function fold(text: string) {
  return text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
}

/** Chỉ giữ chữ / số / # (mọi chữ cái Unicode), còn lại thành một dấu cách; thêm cách ở hai đầu để so khớp nguyên từ. */
function normalize(text: string) {
  return ` ${text.replace(/[^\p{L}\p{N}#]+/gu, ' ').trim()} `;
}

/**
 * Những cụm từ khoá mà khi BỎ DẤU sẽ trùng một câu rất thông dụng, nên vẫn bắt buộc gõ đúng dấu mới tính:
 * "cố vấn" → "co van" (trùng "có vấn đề"), "thú y" → "thu y" ("thu ý kiến"), "hạt cho" → "hat cho" ("hát cho"),
 * "ôn thi" → "on thi" ("ổn thì"), "nuôi chó" → "nuoi cho" ("nuôi cho lớn"), "đội hình" → "doi hinh" ("đổi hình đại diện").
 */
export const NEED_ACCENTS = new Set(['cố vấn', 'thú y', 'hạt cho', 'ôn thi', 'nuôi chó', 'đội hình']);

// Chuẩn bị sẵn từ khoá (làm một lần lúc khởi động). Mỗi từ khoá có:
//  - withAccents: dạng giữ dấu, dùng khi bài viết CÓ DẤU → phải khớp đúng dấu ("phím" ≠ "phim", "trồng" ≠ "trong").
//  - withoutAccents: dạng bỏ dấu, dùng khi bài viết gõ KHÔNG DẤU ("di du lich da lat"). Chỉ có ở từ khoá vốn không dấu ("gym", "code")
//    và ở cụm nhiều từ ("du lịch" → "du lich"); từ đơn có dấu thì không có (null) vì bỏ dấu rất dễ nhầm ("chó" → "cho", "trồng" → "trong").
//  - points: cụm nhiều từ = 2 điểm (rõ nghĩa hơn), từ đơn = 1 điểm.
const KEYWORDS = TOPIC_LIST.map((topic) => ({
  id: topic.id,
  keywords: topic.keywords.map((keyword) => {
    const isPhrase = keyword.includes(' ');
    const hasAccents = fold(keyword) !== keyword;
    const usableWithoutAccents = !hasAccents || (isPhrase && !NEED_ACCENTS.has(keyword));
    return {
      withAccents: normalize(keyword),
      withoutAccents: usableWithoutAccents ? normalize(fold(keyword)) : null,
      points: isPhrase ? 2 : 1,
    };
  }),
}));
const MIN_SCORE = 1;

/**
 * Tự gán nhãn: chấm điểm từng chủ đề theo số từ khoá xuất hiện (cụm nhiều từ = 2 điểm, từ đơn = 1 điểm; từ khoá phải đứng nguyên từ),
 * #hashtag trùng tên chủ đề (#dulich, #làmđẹp...) được cộng 4 điểm. Trả về tối đa `max` chủ đề điểm cao nhất (rỗng nếu không đủ căn cứ).
 */
export function classifyText(text: string, max = 2): string[] {
  const typedWithoutAccents = fold(text) === text.toLowerCase();
  const withAccents = normalize(text.normalize('NFC').toLowerCase());
  const withoutAccents = normalize(fold(text));
  const scores = KEYWORDS.map(({ id, keywords }) => {
    let score = 0;
    for (const keyword of keywords) {
      const found = typedWithoutAccents
        ? keyword.withoutAccents !== null && withoutAccents.includes(keyword.withoutAccents)
        : withAccents.includes(keyword.withAccents);
      if (found) score += keyword.points;
    }
    if (withoutAccents.includes(` #${id.replace(/-/g, '')} `)) score += 4; // hashtag có dấu hay không đều được (#dulich, #dulịch)
    return { id, score };
  });
  return scores
    .filter((s) => s.score >= MIN_SCORE)
    .sort((x, y) => y.score - x.score)
    .slice(0, max)
    .map((s) => s.id);
}

/** Nhãn của một bài: người đăng đã chọn thì dùng, chưa chọn thì tự động gán theo nội dung. */
export function topicsFor(content: string | undefined, chosen?: string[]) {
  return chosen?.length ? [...new Set(chosen)] : classifyText(content ?? '');
}
