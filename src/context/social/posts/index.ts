import { SocialStore } from '../store';
import { postLoadingPart } from './loading';
import { postActionsPart } from './actions';

// PHẦN BÀI VIẾT của SocialContext, chia làm hai file:
//   loading.ts — TẢI bài: bảng tin trang chủ (cuộn vô hạn), danh sách bài theo trang (trang cá nhân, đã lưu,
//                hashtag, nhóm, Trang), Kỷ niệm, một bài lẻ
//   actions.ts — THAO TÁC với bài: đăng / sửa / xoá / thả cảm xúc / lưu / ghim / chia sẻ / ẩn bài,
//                bình chọn thăm dò, ghim bình luận, tắt bình luận

export { POSTS_PAGE } from './loading';

export function postsPart(store: SocialStore) {
  return { ...postLoadingPart(store), ...postActionsPart(store) };
}
