import React, { useState } from 'react';
import { Mail } from 'lucide-react';
import { api } from '../../utils/api';
import { errorText } from '../../utils/errorText';
import { FormField } from '../../components/ui';
import { AuthLayout, SubmitButton, SuccessMessage, ErrorBox, BackToLogin } from '../../layout/AuthLayout';

// Trang quên mật khẩu (/forgot-password): nhập email → server gửi email chứa link đặt lại mật khẩu.
// Server luôn trả "ok" dù email có tồn tại hay không (để người lạ không dò được ai có tài khoản).
// Vì vậy chỉ khi mất mạng hoặc gửi quá nhiều lần mới có lỗi, và lỗi đó phải hiện ra: im lặng thì người dùng ngồi chờ một email không bao giờ tới.

export const ForgotPasswordPage: React.FC = () => {
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError('');
    try {
      await api.post('/auth/forgot-password', { email });
      setSent(true);
    } catch (err) {
      setError(errorText(err));
    }
    setLoading(false);
  };

  return (
    <AuthLayout subtitle="Khôi phục quyền truy cập tài khoản">
      {sent ? (
        <SuccessMessage title="Đã gửi hướng dẫn!">
          Vui lòng kiểm tra hòm thư <b>{email}</b> để đặt lại mật khẩu.
        </SuccessMessage>
      ) : (
        <>
          <h2 className="page-title mb-2">Quên mật khẩu?</h2>
          <p className="text-xs text-slate-500 mb-5">Nhập email đăng ký, chúng tôi sẽ gửi liên kết để đặt lại mật khẩu mới.</p>
          <ErrorBox message={error} />
          <form onSubmit={handleSubmit} className="space-y-4">
            <FormField
              label="Email tài khoản"
              icon={Mail}
              type="email"
              required
              autoFocus
              autoComplete="email"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
            <SubmitButton loading={loading}>{loading ? 'Đang gửi...' : 'Gửi yêu cầu khôi phục'}</SubmitButton>
          </form>
        </>
      )}
      <BackToLogin />
    </AuthLayout>
  );
};
