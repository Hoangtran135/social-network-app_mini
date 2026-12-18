import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Lock, Mail, ArrowRight, User as UserIcon, AtSign } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ChipButton, FormField } from '../../components/ui';
import { TopicPicker } from '../../components/common/TopicPicker';
import { PURPOSES } from '../../utils/topics';
import { toggleId } from '../../utils/toggleId';
import { AuthLayout, SubmitButton, ErrorBox } from '../../layout/AuthLayout';

// Trang đăng ký (/register): tạo tài khoản mới; server trả token luôn nên đăng ký xong là vào thẳng bảng tin.

export const RegisterPage: React.FC = () => {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', username: '', email: '', password: '' });
  const [interests, setInterests] = useState<string[]>([]);
  const [purposes, setPurposes] = useState<string[]>([]);
  const [location, setLocation] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const setField = (key: keyof typeof form) => (e: React.ChangeEvent<HTMLInputElement>) => setForm({ ...form, [key]: e.target.value });

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const result = await register(form.name, form.username, form.email, form.password, { interests, purposes, location: location.trim() || undefined });
    setLoading(false);
    if (result === true) navigate('/');
    else setError(result);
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
        <fieldset className="pt-2 border-t border-slate-100 space-y-4">
          <legend className="field-label pt-3">Làm quen với bạn (không bắt buộc)</legend>
          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">
              Bạn quan tâm đến chủ đề nào? <span className="font-normal text-slate-400">(chọn tối đa 8)</span>
            </p>
            <TopicPicker value={interests} onChange={setInterests} label="Chủ đề quan tâm" />
          </div>
          <div>
            <p className="text-sm font-semibold text-slate-700 mb-2">Bạn dùng SocialNet để làm gì?</p>
            <div role="group" aria-label="Mục đích sử dụng" className="flex flex-wrap gap-2">
              {PURPOSES.map((p) => (
                <ChipButton key={p.id} selected={purposes.includes(p.id)} onClick={() => setPurposes(toggleId(purposes, p.id))}>
                  {p.label}
                </ChipButton>
              ))}
            </div>
          </div>
          <FormField
            label="Bạn đang sống ở đâu?"
            autoComplete="address-level1"
            placeholder="Vd: Hà Nội"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            maxLength={100}
          />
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
