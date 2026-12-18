import { useSocial } from '../context/SocialContext';
import { Post } from '../types';
import { postHref } from '../utils/searchFormat';

// Nút "Sao chép liên kết" của bài viết và reel: chép đường dẫn mở thẳng bài đó vào bộ nhớ tạm rồi báo kết quả.
// Trình duyệt chỉ cho chép khi trang chạy https hoặc localhost; nơi khác thì lệnh chép lỗi → báo cho người dùng biết.

export function useCopyPostLink() {
  const { showToast } = useSocial();

  return async (post: Post) => {
    try {
      await navigator.clipboard.writeText(window.location.origin + postHref(post));
      showToast(post.kind === 'reel' ? 'Đã sao chép liên kết reel!' : 'Đã sao chép liên kết bài viết!');
    } catch {
      showToast('Không sao chép được liên kết.', 'error');
    }
  };
}
