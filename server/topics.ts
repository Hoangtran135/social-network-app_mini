// Danh sách chủ đề (nhãn) của bài viết và bộ tự động gán nhãn theo nội dung.
// Dùng cho: gán nhãn bài viết, sở thích khi đăng ký, gợi ý bài viết / bạn bè theo điểm chung. (Danh sách ở phía giao diện: src/utils/topics.ts — có test kiểm tra hai bên khớp nhau.)

export interface TopicDef {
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
  { id: 'game', label: 'Game', keywords: ['game', 'rank', 'leo rank', 'esports', 'liên minh', 'steam', 'đồ họa', 'chơi game', 'gamer', 'pc gaming', 'đội hình'] },
  { id: 'khoi-nghiep', label: 'Khởi nghiệp', keywords: ['khởi nghiệp', 'startup', 'kinh doanh', 'khách hàng', 'doanh thu', 'marketing', 'dòng tiền', 'đầu tư', 'cố vấn', 'thương hiệu', 'bán hàng', 'tài chính'] },
  { id: 'lam-vuon', label: 'Làm vườn', keywords: ['làm vườn', 'trồng', 'cây', 'hoa hồng', 'sen đá', 'rau', 'chậu', 'tưới', 'sân thượng', 'vườn', 'hạt giống', 'bón'] },
  { id: 'lam-dep', label: 'Làm đẹp', keywords: ['làm đẹp', 'skincare', 'chăm da', 'son', 'trang điểm', 'makeup', 'kem chống nắng', 'kiểu tóc', 'tóc', 'dưỡng ẩm', 'mỹ phẩm', 'spa'] },
  { id: 'gia-dinh', label: 'Gia đình', keywords: ['gia đình', 'ba mẹ', 'bố mẹ', 'con gái', 'con trai', 'mẹ bỉm', 'bé nhà', 'về quê', 'sinh nhật ba', 'bà ngoại', 'em bé', 'cả nhà'] },
];

export const TOPIC_IDS = TOPIC_LIST.map((t) => t.id) as [string, ...string[]];
export const topicLabel = (id: string) => TOPIC_LIST.find((t) => t.id === id)?.label ?? id;
/** "du lịch" (nhãn chữ thường, dùng trong dữ liệu mẫu) → "du-lich". */
export const topicIdByLabel = (label: string) => TOPIC_LIST.find((t) => t.label.toLowerCase() === label.toLowerCase())?.id;

/** Bỏ dấu + chữ thường ("Làm đẹp" → "lam dep"). */
const fold = (text: string) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D').toLowerCase();
/** Chỉ giữ chữ / số / # (mọi chữ cái Unicode), còn lại thành một dấu cách; thêm cách ở hai đầu để so khớp nguyên từ. */
const normalize = (text: string) => ` ${text.replace(/[^\p{L}\p{N}#]+/gu, ' ').trim()} `;

// Từ khoá CÓ DẤU phải khớp đúng dấu (vd "trồng" ≠ "trong", "chó" ≠ "cho") để không nhận nhầm từ phổ biến; từ khoá KHÔNG dấu thì so khớp trên chữ đã bỏ dấu
// để người gõ không dấu ("lam dep", "du lich") vẫn được nhận.
const COMPILED = TOPIC_LIST.map((t) => ({ id: t.id, keywords: t.keywords.map((k) => ({ needle: normalize(k), plain: fold(k) === k.toLowerCase(), multi: k.trim().includes(' ') })) }));
const MIN_SCORE = 1;

/**
 * Tự gán nhãn: chấm điểm từng chủ đề theo số từ khoá xuất hiện (cụm nhiều từ = 2 điểm, từ đơn = 1 điểm; từ khoá phải đứng nguyên từ),
 * #hashtag trùng tên chủ đề (#dulich, #làmđẹp...) được cộng 4 điểm. Trả về tối đa `max` chủ đề điểm cao nhất (rỗng nếu không đủ căn cứ).
 */
export function classifyText(text: string, max = 2): string[] {
  const exact = normalize(text.normalize('NFC').toLowerCase());
  const folded = normalize(fold(text));
  const unaccented = fold(text) === text.toLowerCase(); // người gõ không dấu → so khớp trên chữ bỏ dấu; có dấu → so khớp đúng dấu ("phím" ≠ "phim")
  const scores = COMPILED.map(({ id, keywords }) => {
    let score = 0;
    for (const { needle, plain, multi } of keywords) if ((plain && unaccented ? folded : exact).includes(needle)) score += multi ? 2 : 1;
    if (folded.includes(` #${id.replace(/-/g, '')} `)) score += 4;
    return { id, score };
  });
  return scores
    .filter((s) => s.score >= MIN_SCORE)
    .sort((x, y) => y.score - x.score)
    .slice(0, max)
    .map((s) => s.id);
}

/** Nhãn của một bài: người đăng đã chọn thì dùng, chưa chọn thì tự động gán theo nội dung. */
export const topicsFor = (content: string | undefined, chosen?: string[]) => (chosen?.length ? [...new Set(chosen)] : classifyText(content ?? ''));
