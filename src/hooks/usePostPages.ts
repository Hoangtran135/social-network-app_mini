import { useEffect, useRef, useState } from 'react';
import { useSocial } from '../context/SocialContext';
import { LoadStatus } from '../context/social/store';
import { Post } from '../types';
import { byNewest } from '../utils/postOrder';

// TẢI DANH SÁCH BÀI VIẾT THEO TRANG: lần đầu 20 bài, bấm "Xem thêm" thì tải 20 bài tiếp theo.
// Dùng cho trang cá nhân, bài đã lưu, hashtag, nhóm và Trang (hiện danh sách bằng components/post/PostPageList.tsx).
//
// Bài tải về được gộp vào danh sách `posts` chung của SocialContext, nhờ vậy thả cảm xúc, sửa, xoá, bài mới qua realtime...
// đều tự cập nhật ở mọi nơi. Vì danh sách chung có cả bài của nơi khác nên phải cho biết bài nào thuộc danh sách này (belongs).

export function usePostPages(
  path: string | null, // API trả về { posts, total }, vd '/users/123/posts'; null = chưa được xem nên chưa tải
  belongs: (post: Post) => boolean,
  order: (a: Post, b: Post) => number = byNewest
) {
  const { posts, loadPostPage, showToast } = useSocial();
  const [status, setStatus] = useState<LoadStatus>('loading');
  const [loaded, setLoaded] = useState(0); // đã tải bao nhiêu bài
  const [total, setTotal] = useState(0); // server có tất cả bao nhiêu bài
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  const list = posts.filter(belongs).sort(order);
  const hasMore = loaded < total;

  const currentPath = useRef(path);
  currentPath.current = path;

  /** Tải một trang, bắt đầu từ bài thứ `skip`. */
  const loadFrom = async (skip: number) => {
    if (!path) return;
    const page = await loadPostPage(path, skip);
    if (currentPath.current !== path) return; // trong lúc chờ đã chuyển sang danh sách khác → bỏ kết quả cũ
    setIsLoadingMore(false);
    if (page) {
      setLoaded(skip + page.count);
      setTotal(page.total);
      setStatus('ready');
    } else if (skip === 0) {
      setStatus('error');
    } else {
      showToast('Không tải thêm được bài viết. Bạn thử lại nhé.', 'error');
    }
  };

  const reload = () => {
    setStatus('loading');
    setLoaded(0);
    setTotal(0);
    setIsLoadingMore(false);
    return loadFrom(0);
  };

  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi danh sách; các hàm được tạo mới mỗi lần render
  }, [path]);

  return {
    list,
    status,
    hasMore,
    isLoadingMore,
    /** Tổng số bài: đã tải hết thì đếm danh sách (tự đúng khi vừa đăng / xoá bài), chưa hết thì dùng số của server. */
    count: hasMore ? total : list.length,
    reload,
    loadMore: () => {
      setIsLoadingMore(true);
      // Vừa xoá / ẩn vài bài thì danh sách trên server cũng ngắn đi chừng đó → lùi vị trí bắt đầu để không bỏ sót bài nào
      return loadFrom(Math.min(loaded, list.length));
    },
  };
}

export type PostPages = ReturnType<typeof usePostPages>;
