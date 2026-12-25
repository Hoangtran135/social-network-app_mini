import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Lock, Mail, ArrowRight, User as UserIcon, AtSign, Cake } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { FormField } from '../../components/ui';
import { Gender } from '../../types';
import { GENDER_LABELS, latestBirthDateForSignUp } from '../../utils/profileInfo';
import { AuthLayout, SubmitButton, ErrorBox } from '../../layout/AuthLayout';

// Trang đăng ký (/register): tạo tài khoản mới; server trả token luôn nên đăng ký xong là vào app ngay.
// Đăng ký thành công thì GuestOnly (App.tsx) tự chuyển sang trang "Làm quen với bạn" (/welcome)
// để chọn chủ đề quan tâm, mục đích dùng, nơi sống.

const GENDERS = Object.keys(GENDER_LABELS) as Gender[];

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '', birthDate: '' });
  const [gender, setGender] = useState<Gender | ''>('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const setField = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (gender === '') {
      setError('Vui lòng chọn giới tính.');
      return;
    }
    setLoading(true);
    const result = await register({ ...form, gender });
    if (result !== true) {
      setError(result);
      setLoading(false);
    }
  };

  return (
    <AuthLayout subtitle="Tạo tài khoản mới và kết nối với bạn bè">
      <h2 className="page-title mb-5">Đăng ký tài khoản</h2>
      <ErrorBox message={error} />
      <form onSubmit={handleSubmit} className="space-y-4">
        <FormField
          label="Họ và tên"
          icon={UserIcon}
          required
          maxLength={100}
          placeholder="Nguyễn Văn A"
          value={form.name}
          onChange={setField('name')}
          autoComplete="name"
          autoFocus
        />
        <FormField
          label="Tên người dùng (@username)"
          icon={AtSign}
          required
          // Cùng luật với server: 3–30 ký tự, chỉ chữ không dấu, số, dấu chấm và gạch dưới
          minLength={3}
          maxLength={30}
          pattern="[a-z0-9_.]+"
          title="Chỉ dùng chữ không dấu, số, dấu chấm và gạch dưới"
          placeholder="nguyenvana"
          autoComplete="username"
          autoCapitalize="none"
          value={form.username}
          // username: chữ thường, không khoảng trắng
          onChange={(e) => setForm({ ...form, username: e.target.value.toLowerCase().replace(/\s+/g, '') })}
        />
        <FormField
          label="Email"
          icon={Mail}
          type="email"
          required
          autoComplete="email"
          placeholder="name@example.com"
          value={form.email}
          onChange={setField('email')}
        />
        <FormField
          label="Mật khẩu"
          icon={Lock}
          type="password"
          required
          minLength={6}
          autoComplete="new-password"
          placeholder="Tối thiểu 6 ký tự"
          value={form.password}
          onChange={setField('password')}
        />
        <div>
          <FormField
            label="Ngày sinh"
            icon={Cake}
            type="date"
            required
            min="1900-01-01"
            max={latestBirthDateForSignUp()}
            autoComplete="bday"
            value={form.birthDate}
            onChange={setField('birthDate')}
          />
          <p className="text-xs text-slate-500 mt-1">Bạn cần đủ 13 tuổi. Người khác chỉ thấy ngày và tháng sinh, không thấy năm.</p>
        </div>
        <fieldset>
          <legend className="field-label mb-1.5">Giới tính</legend>
          <div className="grid grid-cols-3 gap-2">
            {GENDERS.map((value) => (
              <label key={value} className="input flex items-center justify-between gap-2 cursor-pointer">
                <span>{GENDER_LABELS[value]}</span>
                <input type="radio" name="gender" value={value} checked={gender === value} onChange={() => setGender(value)} />
              </label>
            ))}
          </div>
        </fieldset>
        <SubmitButton loading={loading}>
          {loading ? 'Đang tạo tài khoản...' : <>Đăng ký tài khoản <ArrowRight className="w-4 h-4" /></>}
        </SubmitButton>
      </form>
      <p className="mt-6 text-center text-xs text-slate-500">
        Đã có tài khoản?{' '}
        <Link to="/login" className="text-blue-600 hover:underline font-semibold">
          Đăng nhập ngay
        </Link>
      </p>
    </AuthLayout>
  );
};
