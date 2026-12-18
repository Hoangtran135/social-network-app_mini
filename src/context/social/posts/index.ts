import { SocialStore } from '../store';
import { postLoadingPart } from './loading';
import { postActionsPart } from './actions';

// PHẦN BÀI VIẾT của SocialContext, chia làm hai file:
//   loading.ts — TẢI bài: bảng tin (cuộn vô hạn), "Dành cho bạn", danh sách bài theo trang (trang cá nhân, đã lưu,
//                hashtag, nhóm, Trang), Kỷ niệm, một bài lẻ
//   actions.ts — THAO TÁC với bài: đăng / sửa / xoá / thả cảm xúc / lưu / ghim / chia sẻ / ẩn bài,
//                bình chọn thăm dò, ghim bình luận, tắt bình luận

export { POSTS_PAGE, loadFirstPosts } from './loading';

export function postsPart(store: SocialStore) {
  return { ...postLoadingPart(store), ...postActionsPart(store) };
}
