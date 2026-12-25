import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRight } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ChipButton, FormField } from '../../components/ui';
import { TopicPicker } from '../../components/common/TopicPicker';
import { PURPOSES } from '../../utils/topics';
import { toggleId } from '../../utils/toggleId';
import { errorText } from '../../utils/errorText';
import { AuthLayout, SubmitButton, ErrorBox } from '../../layout/AuthLayout';
import { FeedLocationState } from '../FeedPage';

// Trang "Làm quen với bạn" (/welcome): mở ngay sau khi đăng ký xong.
// Hỏi chủ đề quan tâm, mục đích dùng và nơi sống (đều không bắt buộc) để bảng tin "Dành cho bạn" có dữ liệu từ ngày đầu.
// Bấm "Bỏ qua" thì vào thẳng bảng tin; sau này vẫn sửa được ở trang Chỉnh sửa hồ sơ.

export const WelcomePage: React.FC = () => {
  const { currentUser, updateProfile } = useAuth();
  const navigate = useNavigate();
  const [interests, setInterests] = useState<string[]>(currentUser?.interests || []);
  const [purposes, setPurposes] = useState<string[]>(currentUser?.purposes || []);
  const [location, setLocation] = useState(currentUser?.location || '');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateProfile({ interests, purposes, location: location.trim() });
      // Mở thẳng tab "Dành cho bạn" để thấy ngay bài theo sở thích vừa chọn
      const feedState: FeedLocationState = { feedFilter: 'foryou' };
      navigate('/', { state: feedState });
    } catch (err) {
      setError(errorText(err, 'Không thể lưu, vui lòng thử lại.'));
      setSaving(false);
    }
  };

  return (
    <AuthLayout subtitle={`Chào mừng ${currentUser?.name || 'bạn'} đến với SocialNet!`}>
      <h2 className="page-title mb-1">Làm quen với bạn</h2>
      <p className="text-sm text-slate-500 mb-5">Trả lời vài câu để chúng tôi gợi ý bài viết và bạn bè hợp với bạn hơn. Không bắt buộc.</p>
      <ErrorBox message={error} />
      <form onSubmit={handleSubmit} className="space-y-5">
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
        <SubmitButton loading={saving}>
          {saving ? 'Đang lưu...' : <>Lưu và bắt đầu <ArrowRight className="w-4 h-4" /></>}
        </SubmitButton>
        <button type="button" onClick={() => navigate('/')} className="btn-secondary w-full">
          Bỏ qua
        </button>
      </form>
    </AuthLayout>
  );
};
