// Các mảnh giao diện nhỏ dùng lại ở nhiều trang. Mỗi nhóm nằm trong một file:
//   PageStates.tsx   — tiêu đề trang, màn hình trống, màn hình lỗi, vòng xoay "đang tải"
//   Skeletons.tsx    — khối xám nhấp nháy giữ chỗ lúc đang tải
//   Buttons.tsx      — nút "Xem thêm", nút tab, nút chọn dạng viên thuốc
//   FormField.tsx    — ô nhập có nhãn (ô mật khẩu có nút hiện / ẩn)
//   Avatars.tsx      — ảnh đại diện tròn, khung ảnh, ảnh vuông của nhóm / trang
//   UserLinks.tsx    — danh sách tên người dùng dạng link
//   CountBadge.tsx   — huy hiệu đếm số đỏ
//   AdminSection.tsx — khung một mục trong tab quản trị
//   DialogShell.tsx  — khung hộp thoại (nền mờ + thẻ trắng)
// Nơi khác chỉ cần: import { PageHeader, Avatar } from '../components/ui';
// (Các class như "card", "btn-primary", "input"... được định nghĩa trong src/index.css.)

export { PageHeader, EmptyState, ErrorState, PageLoading } from './PageStates';
export { Skeleton, PostSkeleton, ListSkeleton } from './Skeletons';
export { LoadMoreButton, TabButton, ChipButton } from './Buttons';
export { FormField } from './FormField';
export { Avatar, AvatarFrame, SquareAvatar } from './Avatars';
export { UserLinks } from './UserLinks';
export { CountBadge } from './CountBadge';
export { AdminSection, MutedText } from './AdminSection';
export { DialogShell } from './DialogShell';
export { DayBars } from './DayBars';
