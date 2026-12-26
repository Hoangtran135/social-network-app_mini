import React, { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { Navbar } from './Navbar';
import { LeftSidebar } from './LeftSidebar';
import { RightSidebar } from './RightSidebar';
import { MobileNav } from './MobileNav';
import { PostFormModal } from '../components/post/PostFormModal';
import { ChatWindowsLayer } from '../components/chat/ChatWindowsLayer';
import { Toast } from '../components/common/Toast';
import { ErrorBoundary } from '../components/common/ErrorBoundary';
import { BackToTopButton } from '../components/common/BackToTopButton';
import { useMediaQuery } from '../hooks/useMediaQuery';

// Bố cục chung của mọi trang sau khi đăng nhập: thanh điều hướng trên cùng, sidebar trái,
// nội dung trang ở giữa (<Outlet />), sidebar phải, thanh điều hướng dưới (chỉ điện thoại),
// cửa sổ chat nổi, toast và nút "Lên đầu trang".
// Khung 3 cột (menu trái | nội dung | cột phải) giống nhau ở mọi trang, chi tiết ở lớp .layout-grid (src/index.css).
// Trang con muốn mở hộp thoại đăng bài thì gọi: const openCreatePost = useOutletContext<() => void>();

// Các mục có nội dung rộng (hồ sơ, bạn bè, nhóm, trang): không có cột phải, nội dung trải sang chỗ của cột phải.
// Xét theo đường dẫn (không chờ trang tải xong) để bố cục không nhảy khi trang còn đang tải.
const WIDE_SECTIONS = ['profile', 'friends', 'groups', 'pages'];

// Các mục chiếm trọn bề ngang (tìm kiếm): bỏ cả menu trái lẫn cột phải, trang tự chia cột bộ lọc | kết quả (giống Facebook).
const FULL_SECTIONS = ['search'];

export const MainLayout: React.FC = () => {
  const [isCreatePostOpen, setIsCreatePostOpen] = useState(false);
  const { pathname } = useLocation();
  const isHome = pathname === '/';
  const section = pathname.split('/')[1]; // "/groups/123" → "groups"
  const isWidePage = WIDE_SECTIONS.includes(section);
  const isFullPage = FULL_SECTIONS.includes(section);
  const openCreatePost = () => setIsCreatePostOpen(true);
  // Cột phải chỉ hiện từ màn ≥ 1280px (xl). Màn nhỏ hơn thì khỏi dựng cho đỡ gọi API thừa
  // (riêng bảng tin vẫn dựng sẵn, CSS sẽ ẩn/hiện theo màn hình).
  const isWideScreen = useMediaQuery('(min-width: 80rem)');
  const showRightColumn = !isWidePage && !isFullPage && (isHome || isWideScreen);

  let gridClass = 'layout-grid';
  if (isWidePage) gridClass = 'layout-grid layout-grid--wide';
  if (isFullPage) gridClass = 'layout-grid layout-grid--full';

  return (
    <div className="layout-root bg-page min-h-screen flex flex-col">
      <Navbar onOpenCreatePost={openCreatePost} />

      {/* pb-24 trên điện thoại chừa chỗ cho thanh điều hướng dưới */}
      <main className="app-container flex-1 py-4 sm:py-6 pb-24 lg:pb-6">
        <div className={gridClass}>
          {!isFullPage && <LeftSidebar />}
          {/* [&>*]:mx-auto — mỗi trang tự giới hạn bề rộng (.page-narrow / .page-medium / .page-wide), ở đây căn giữa chúng */}
          <div className="layout-content min-w-0 [&>*]:mx-auto">
            <ErrorBoundary resetKey={pathname}>
              <Outlet context={openCreatePost} />
            </ErrorBoundary>
          </div>
          {showRightColumn && (
            <div className="layout-right hidden xl:block">
              <RightSidebar />
            </div>
          )}
        </div>
      </main>

      <MobileNav onOpenCreatePost={openCreatePost} />
      {isCreatePostOpen && <PostFormModal onClose={() => setIsCreatePostOpen(false)} />}
      <ChatWindowsLayer />
      <Toast />
      <BackToTopButton />
    </div>
  );
};
