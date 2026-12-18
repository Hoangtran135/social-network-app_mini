import React, { createContext, useContext, useEffect, useState } from 'react';
import { RelationshipStatus, User } from '../types';
import { api, ApiError, getToken, setToken, SESSION_ENDED_EVENT } from '../utils/api';
import { disconnectSocket, reconnectSocket } from '../utils/socket';
import { errorText } from '../utils/errorText';

// Quản lý ĐĂNG NHẬP cho toàn ứng dụng: người đang đăng nhập (currentUser), đăng nhập, đăng ký, đăng xuất,
// sửa hồ sơ, chặn / bỏ chặn. Component nào cần thì gọi: const { currentUser, logout } = useAuth();

/** Lỗi 401 = server từ chối token (hết hạn / không hợp lệ / tài khoản bị khoá). Lỗi khác chỉ là trục trặc tạm thời. */
function isTokenRejected(error: unknown) {
  return error instanceof ApiError && error.status === 401;
}

function useAuthState() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  // Đang kiểm tra token lúc mở app (trong lúc này App.tsx hiện vòng xoay)
  const [isLoading, setIsLoading] = useState(true);
  // Lúc mở app không hỏi được server (mất mạng, server bận) → App.tsx hiện màn hình "Thử lại" thay vì đăng xuất
  const [connectionFailed, setConnectionFailed] = useState(false);
  // Tăng lên mỗi lần bấm "Thử lại" → useEffect bên dưới chạy lại bước kiểm tra token
  const [attempt, setAttempt] = useState(0);

  // Mở app: có token thì hỏi server token còn hợp lệ không và lấy thông tin người dùng
  useEffect(() => {
    if (!getToken()) {
      setIsLoading(false);
      return;
    }
    const checkSession = async () => {
      try {
        const { user } = await api.get<{ user: User }>('/auth/me');
        setCurrentUser(user);
      } catch (error) {
        if (isTokenRejected(error)) setToken(null); // token hỏng → bỏ token, RequireLogin đưa về /login
        else setConnectionFailed(true); // mất mạng / server bận (429, 500): GIỮ token để thử lại, không đăng xuất oan
      } finally {
        setIsLoading(false);
      }
    };
    checkSession();
  }, [attempt]);

  // Phiên bị server chấm dứt (token hết hạn, tài khoản bị khoá...) → coi như đã đăng xuất; RequireLogin sẽ chuyển về /login
  useEffect(() => {
    const onSessionEnded = () => {
      setCurrentUser(null);
      disconnectSocket();
    };
    window.addEventListener(SESSION_ENDED_EVENT, onSessionEnded);
    return () => window.removeEventListener(SESSION_ENDED_EVENT, onSessionEnded);
  }, []);

  /** Đăng nhập / đăng ký. Thành công → lưu token và người dùng, trả về true; thất bại → trả về câu báo lỗi để trang hiện lên. */
  const signIn = async (path: '/auth/login' | '/auth/register', body: object): Promise<true | string> => {
    try {
      const { token, user } = await api.post<{ token: string; user: User }>(path, body);
      setToken(token);
      setCurrentUser(user);
      return true;
    } catch (error) {
      return errorText(error);
    }
  };

  /** Các API sửa thông tin của chính mình đều trả về { user } mới → cập nhật lại currentUser. */
  const updateMe = async (request: Promise<{ user: User }>) => setCurrentUser((await request).user);

  return {
    currentUser,
    isLoading,
    connectionFailed,
    /** Bấm "Thử lại" trên màn hình lỗi kết nối → kiểm tra token lại từ đầu. */
    retryConnection: () => {
      setConnectionFailed(false);
      setIsLoading(true);
      setAttempt((count) => count + 1);
    },
    /** true = đã đăng nhập; chuỗi = câu báo lỗi (sai mật khẩu, tài khoản bị khoá, thử quá nhiều lần, mất mạng...). */
    login: (email: string, password: string) => signIn('/auth/login', { email, password }),
    /** Trả về giống login. extra: câu hỏi làm quen lúc đăng ký (chủ đề quan tâm, mục đích dùng, nơi sống) — không bắt buộc. */
    register: (name: string, username: string, email: string, password: string, extra: { interests?: string[]; purposes?: string[]; location?: string } = {}) =>
      signIn('/auth/register', { name, username, email, password, ...extra }),
    logout: () => {
      api.post('/auth/logout').catch(() => {});
      setToken(null);
      setCurrentUser(null);
      disconnectSocket();
    },
    /** Tải lại thông tin tài khoản từ server (vd sau khi xác minh email). Trả về emailVerified mới nhất. */
    refreshUser: async () => {
      const { user } = await api.get<{ user: User }>('/auth/me');
      setCurrentUser(user);
      return user.emailVerified;
    },
    resendVerification: () => api.post('/auth/resend-verification'),
    /** Đổi mật khẩu: server đăng xuất mọi thiết bị khác và cấp token mới cho thiết bị này. Sai mật khẩu hiện tại → ném ApiError. */
    changePassword: async (currentPassword: string, newPassword: string) => {
      const { token } = await api.patch<{ token: string }>('/users/me/password', { currentPassword, newPassword });
      setToken(token);
      reconnectSocket();
    },
    /** Sửa hồ sơ. relationship = '' nghĩa là bỏ hiển thị tình trạng mối quan hệ. */
    updateProfile: (data: Partial<Omit<User, 'relationship'>> & { relationship?: RelationshipStatus | '' }) => updateMe(api.patch('/users/me', data)),
    blockUser: (userId: string) => updateMe(api.post(`/users/${userId}/block`)),
    unblockUser: (userId: string) => updateMe(api.delete(`/users/${userId}/block`)),
  };
}

const AuthContext = createContext<ReturnType<typeof useAuthState> | null>(null);

interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => (
  <AuthContext.Provider value={useAuthState()}>{children}</AuthContext.Provider>
);

// eslint-disable-next-line react-refresh/only-export-components -- hook dùng context đặt chung file với Provider cho dễ tìm
export function useAuth() {
  return useContext(AuthContext)!;
}
