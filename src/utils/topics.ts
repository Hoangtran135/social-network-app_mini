// Chủ đề (nhãn) của bài viết và sở thích người dùng. Phải khớp danh sách ở server/utils/topics.ts (có test kiểm tra).

export interface Topic {
  id: string;
  label: string;
  emoji: string;
}

export const TOPICS: Topic[] = [
  { id: 'du-lich', label: 'Du lịch', emoji: '✈️' },
  { id: 'am-thuc', label: 'Ẩm thực', emoji: '🍜' },
  { id: 'cong-nghe', label: 'Công nghệ', emoji: '💻' },
  { id: 'am-nhac', label: 'Âm nhạc', emoji: '🎵' },
  { id: 'the-thao', label: 'Thể thao', emoji: '🏃' },
  { id: 'sach', label: 'Sách', emoji: '📚' },
  { id: 'phim-anh', label: 'Phim ảnh', emoji: '🎬' },
  { id: 'nhiep-anh', label: 'Nhiếp ảnh', emoji: '📷' },
  { id: 'hoc-tap', label: 'Học tập', emoji: '🎓' },
  { id: 'thu-cung', label: 'Thú cưng', emoji: '🐶' },
  { id: 'game', label: 'Game', emoji: '🎮' },
  { id: 'khoi-nghiep', label: 'Khởi nghiệp', emoji: '🚀' },
  { id: 'lam-vuon', label: 'Làm vườn', emoji: '🌱' },
  { id: 'lam-dep', label: 'Làm đẹp', emoji: '💄' },
  { id: 'gia-dinh', label: 'Gia đình', emoji: '👨‍👩‍👧' },
];

export function topicById(id: string) {
  return TOPICS.find((t) => t.id === id);
}

export function topicLabel(id: string) {
  return topicById(id)?.label ?? id;
}

/** Mục đích dùng mạng xã hội (câu hỏi ở trang chào mừng /welcome sau khi đăng ký). */
export const PURPOSES = [
  { id: 'make-friends', label: 'Kết bạn mới' },
  { id: 'follow-news', label: 'Theo dõi tin tức, xu hướng' },
  { id: 'share-moments', label: 'Chia sẻ khoảnh khắc' },
  { id: 'learn', label: 'Học hỏi kiến thức' },
  { id: 'business', label: 'Kinh doanh, quảng bá' },
  { id: 'entertainment', label: 'Giải trí' },
] as const;
