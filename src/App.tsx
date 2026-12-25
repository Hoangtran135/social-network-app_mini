import React, { useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocialProvider } from './context/SocialContext';
import { ChatWindowsProvider } from './context/ChatWindowsContext';
import { ConfirmDialogProvider } from './context/ConfirmDialogContext';
import { ThemeProvider } from './context/ThemeContext';
import { MainLayout } from './layout/MainLayout';
import { LoginPage } from './pages/auth/LoginPage';
import { RegisterPage } from './pages/auth/RegisterPage';
import { ForgotPasswordPage } from './pages/auth/ForgotPasswordPage';
import { ResetPasswordPage } from './pages/auth/ResetPasswordPage';
import { FeedPage } from './pages/FeedPage';
import { ProfilePage } from './pages/ProfilePage';
import { EditProfilePage } from './pages/settings/EditProfilePage';
import { FriendsPage } from './pages/FriendsPage';
import { NotificationsPage } from './pages/NotificationsPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { BlockedUsersPage } from './pages/settings/BlockedUsersPage';
import { SavedPostsPage } from './pages/SavedPostsPage';
import { MemoriesPage } from './pages/MemoriesPage';
import { HashtagPage } from './pages/HashtagPage';
import { GroupsPage } from './pages/GroupsPage';
import { GroupPage } from './pages/GroupPage';
import { PagesPage } from './pages/PagesPage';
import { PagePage } from './pages/PagePage';
import { ReelsPage } from './pages/ReelsPage';
import { SearchPage } from './pages/SearchPage';
import { PostPage } from './pages/PostPage';
import { WelcomePage } from './pages/auth/WelcomePage';
import { AdminLayout } from './layout/AdminLayout';
import { AdminDashboardPage } from './pages/admin/AdminDashboardPage';
import { AdminUsersPage } from './pages/admin/AdminUsersPage';
import { AdminPostsPage } from './pages/admin/AdminPostsPage';
import { AdminCommentsPage } from './pages/admin/AdminCommentsPage';
import { AdminGroupsPage } from './pages/admin/AdminGroupsPage';
import { AdminReportsPage } from './pages/admin/AdminReportsPage';
import { AdminAnnouncementsPage } from './pages/admin/AdminAnnouncementsPage';
import { AdminAuditPage } from './pages/admin/AdminAuditPage';
import { PageLoading } from './components/ui';
import { titleForPath } from './utils/pageTitle';

// Component gốc của giao diện: bọc các "Provider" (dữ liệu dùng chung) và khai báo đường dẫn → trang.
// Thứ tự lồng Provider quan trọng: SocialProvider cần biết ai đang đăng nhập nên phải nằm TRONG AuthProvider.

/** Mở app mà không hỏi được server (mất mạng, server bận) → báo lỗi và cho thử lại, vẫn giữ đăng nhập. */
const ConnectionError: React.FC = () => {
  const { retryConnection } = useAuth();
  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div role="alert" className="card p-6 max-w-sm text-center space-y-3">
        <p className="font-semibold">Không kết nối được tới máy chủ</p>
        <p className="text-sm text-slate-500">Mạng đang chập chờn hoặc máy chủ đang bận. Vui lòng thử lại sau giây lát.</p>
        <button className="btn-primary" onClick={retryConnection}>Thử lại</button>
      </div>
    </div>
  );
};

interface RequireLoginProps {
  children: React.ReactNode;
}

/** Trang cần đăng nhập: đang kiểm tra token thì hiện vòng xoay, lỗi kết nối thì cho thử lại, chưa đăng nhập thì chuyển về /login. */
const RequireLogin: React.FC<RequireLoginProps> = ({ children }) => {
  const { currentUser, isLoading, connectionFailed } = useAuth();
  if (isLoading) return <div className="min-h-screen"><PageLoading /></div>;
  if (connectionFailed) return <ConnectionError />;
  return currentUser ? <>{children}</> : <Navigate to="/login" replace />;
};

interface GuestOnlyProps {
  children: React.ReactNode;
}

/**
 * Trang dành cho người CHƯA đăng nhập (đăng nhập, đăng ký, quên mật khẩu): đã đăng nhập rồi thì về bảng tin.
 * (Đặt lại mật khẩu KHÔNG dùng: người dùng hay bấm liên kết trong email khi đang đăng nhập.)
 */
const GuestOnly: React.FC<GuestOnlyProps> = ({ children }) => {
  const { currentUser, isLoading, justRegistered } = useAuth();
  if (isLoading) return <div className="min-h-screen"><PageLoading /></div>;
  if (!currentUser) return <>{children}</>;
  // Vừa đăng ký xong → sang trang "Làm quen với bạn"; còn lại về bảng tin
  return <Navigate to={justRegistered ? '/welcome' : '/'} replace />;
};

interface RequireAdminProps {
  children: React.ReactNode;
}

/** Trang chỉ dành cho quản trị hệ thống (đặt TRONG RequireLogin): người dùng thường bị đưa về bảng tin. Quyền bị thu hồi lúc đang xem cũng bị đưa ra ngay. */
const RequireAdmin: React.FC<RequireAdminProps> = ({ children }) => {
  const { currentUser } = useAuth();
  return currentUser?.role === 'admin' ? <>{children}</> : <Navigate to="/" replace />;
};

/** Chuyển sang trang khác thì cuộn lên đầu trang (đổi query như ?tab= thì không cuộn). */
export const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

/** Đổi tiêu đề tab trình duyệt theo trang đang mở (bảng tên trang ở utils/pageTitle.ts). */
export const PageTitle: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = titleForPath(pathname);
  }, [pathname]);
  return null;
};

/** Khai báo đường dẫn → trang (tách riêng để bộ test dựng lại đúng cây Route mà không cần BrowserRouter). */
export const AppRoutes: React.FC = () => (
  <Routes>
    <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
    <Route path="/register" element={<GuestOnly><RegisterPage /></GuestOnly>} />
    <Route path="/forgot-password" element={<GuestOnly><ForgotPasswordPage /></GuestOnly>} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    {/* Ngay sau khi đăng ký: hỏi chủ đề quan tâm, mục đích dùng, nơi sống (cần đăng nhập, không nằm trong MainLayout) */}
    <Route path="/welcome" element={<RequireLogin><WelcomePage /></RequireLogin>} />

    {/* Các trang dưới đây cần đăng nhập, hiển thị bên trong MainLayout (navbar + sidebar) */}
    <Route element={<RequireLogin><MainLayout /></RequireLogin>}>
      <Route path="/" element={<FeedPage />} />
      <Route path="/profile/:id" element={<ProfilePage />} />
      <Route path="/settings/profile" element={<EditProfilePage />} />
      <Route path="/settings" element={<SettingsPage />} />
      <Route path="/settings/blocked" element={<BlockedUsersPage />} />
      <Route path="/friends" element={<FriendsPage />} />
      <Route path="/notifications" element={<NotificationsPage />} />
      <Route path="/saved" element={<SavedPostsPage />} />
      <Route path="/memories" element={<MemoriesPage />} />
      <Route path="/hashtag/:tag" element={<HashtagPage />} />
      <Route path="/groups" element={<GroupsPage />} />
      <Route path="/groups/:id" element={<GroupPage />} />
      <Route path="/pages" element={<PagesPage />} />
      <Route path="/pages/:id" element={<PagePage />} />
      <Route path="/reels" element={<ReelsPage />} />
      <Route path="/search" element={<SearchPage />} />
      <Route path="/post/:id" element={<PostPage />} />
    </Route>

    {/* Khu quản trị hệ thống: bố cục riêng (AdminLayout), chỉ tài khoản có quyền admin */}
    <Route path="/admin" element={<RequireLogin><RequireAdmin><AdminLayout /></RequireAdmin></RequireLogin>}>
      <Route index element={<AdminDashboardPage />} />
      <Route path="users" element={<AdminUsersPage />} />
      <Route path="posts" element={<AdminPostsPage />} />
      <Route path="comments" element={<AdminCommentsPage />} />
      <Route path="groups" element={<AdminGroupsPage />} />
      <Route path="reports" element={<AdminReportsPage />} />
      <Route path="announcements" element={<AdminAnnouncementsPage />} />
      <Route path="audit" element={<AdminAuditPage />} />
    </Route>

    <Route path="*" element={<Navigate to="/" replace />} />
  </Routes>
);

interface AppProvidersProps {
  children: React.ReactNode;
}

/** Các Provider dùng chung. Thứ tự lồng quan trọng: SocialProvider cần biết ai đang đăng nhập nên phải nằm TRONG AuthProvider. */
export const AppProviders: React.FC<AppProvidersProps> = ({ children }) => (
  <ThemeProvider>
    <ConfirmDialogProvider>
      <AuthProvider>
        <SocialProvider>
          <ChatWindowsProvider>{children}</ChatWindowsProvider>
        </SocialProvider>
      </AuthProvider>
    </ConfirmDialogProvider>
  </ThemeProvider>
);

export const App: React.FC = () => {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <PageTitle />
      <AppProviders>
        <AppRoutes />
      </AppProviders>
    </BrowserRouter>
  );
};
