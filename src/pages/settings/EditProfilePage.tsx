import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Loader2, Save } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useSocial } from '../../context/SocialContext';
import { useFileUpload } from '../../hooks/useFileUpload';
import { errorText } from '../../utils/errorText';
import { SOCIAL_PLATFORMS, isValidSocialUrl } from '../../utils/socialLinks';
import { TopicPicker } from '../../components/common/TopicPicker';
import { AvatarFrame as FrameKey, RelationshipStatus, SocialPlatform } from '../../types';
import { ProfileImagesSection } from '../../components/settings/ProfileImagesSection';
import { AvatarFramePicker } from '../../components/settings/AvatarFramePicker';
import { SocialLinksFields } from '../../components/settings/SocialLinksFields';
import { PersonalInfoFields, PersonalInfo } from '../../components/settings/PersonalInfoFields';

// Trang sửa hồ sơ (/settings/profile): ảnh bìa, ảnh đại diện, khung ảnh, mạng xã hội, chủ đề quan tâm, thông tin cá nhân.
// Chọn ảnh là upload ngay, nhưng chỉ khi bấm "Lưu thay đổi" hồ sơ mới được cập nhật.
// Các khối của form nằm trong thư mục components/settings/.

/** Chữ trên nút lưu: đang lưu / đang tải ảnh lên / bình thường. */
function saveButtonText(saving: boolean, isUploading: boolean) {
  if (saving) return 'Đang lưu...';
  if (isUploading) return 'Đang tải ảnh...';
  return 'Lưu thay đổi';
}

export const EditProfilePage: React.FC = () => {
  const { currentUser, updateProfile } = useAuth();
  const { showToast } = useSocial();
  const navigate = useNavigate();
  const profileLink = `/profile/${currentUser?.id}`;

  // Mỗi ô nhập lấy giá trị ban đầu từ hồ sơ hiện tại
  const [saving, setSaving] = useState(false);
  const [avatar, setAvatar] = useState(currentUser?.avatar || '');
  const [coverImage, setCoverImage] = useState(currentUser?.coverImage || '');
  const [frame, setFrame] = useState<FrameKey>(currentUser?.avatarFrame || 'none');
  const [interests, setInterests] = useState<string[]>(currentUser?.interests || []);
  const [links, setLinks] = useState(() => {
    const initial = {} as Record<SocialPlatform, string>;
    for (const platform of SOCIAL_PLATFORMS) initial[platform.key] = currentUser?.socialLinks?.[platform.key] || '';
    return initial;
  });
  const [info, setInfo] = useState<PersonalInfo>({
    name: currentUser?.name || '',
    bio: currentUser?.bio || '',
    workplace: currentUser?.workplace || '',
    education: currentUser?.education || '',
    location: currentUser?.location || '',
    website: currentUser?.website || '',
    birthDate: currentUser?.birthDate || '', // "YYYY-MM-DD", rỗng = chưa nhập
    relationship: (currentUser?.relationship || '') as RelationshipStatus | '',
    gender: currentUser?.gender || '',
  });

  const avatarUpload = useFileUpload((files) => setAvatar(files[0].url));
  const coverUpload = useFileUpload((files) => setCoverImage(files[0].url));
  const isUploading = avatarUpload.isUploading || coverUpload.isUploading;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving || isUploading) return;
    const badPlatform = SOCIAL_PLATFORMS.find((platform) => !isValidSocialUrl(links[platform.key]));
    if (badPlatform) {
      showToast(`Liên kết ${badPlatform.label} phải bắt đầu bằng http:// hoặc https://`, 'error');
      return;
    }
    setSaving(true);
    try {
      const socialLinks: Record<string, string> = {};
      for (const platform of SOCIAL_PLATFORMS) socialLinks[platform.key] = links[platform.key].trim();
      // Chưa chọn giới tính ('') thì không gửi, để server giữ nguyên
      const gender = info.gender || undefined;
      await updateProfile({ ...info, gender, avatar, coverImage, interests, avatarFrame: frame, socialLinks });
      showToast('Đã lưu thông tin trang cá nhân!');
      navigate(profileLink);
    } catch (err) {
      showToast(errorText(err, 'Không thể lưu thông tin, vui lòng thử lại.'), 'error');
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="page-medium space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="page-title">Chỉnh sửa hồ sơ</h1>
        <Link to={profileLink} className="btn-secondary btn-sm">
          <ArrowLeft className="w-4 h-4" /> Quay lại trang cá nhân
        </Link>
      </div>

      <ProfileImagesSection avatar={avatar} coverImage={coverImage} frame={frame} avatarUpload={avatarUpload} coverUpload={coverUpload} />
      <AvatarFramePicker avatar={avatar} value={frame} onChange={setFrame} />
      <SocialLinksFields links={links} onChange={setLinks} />

      <div className="card rounded-2xl p-5 sm:p-6 space-y-3">
        <h3 className="section-title">Chủ đề bạn quan tâm</h3>
        <p className="text-xs text-slate-500">Dùng để gợi ý bài viết và bạn bè phù hợp ở mục "Dành cho bạn" (chọn tối đa 8).</p>
        <TopicPicker value={interests} onChange={setInterests} label="Chủ đề quan tâm" />
      </div>

      <PersonalInfoFields username={currentUser?.username} value={info} onChange={setInfo} />

      {/* Trên điện thoại xếp dọc, nút chính ở trên */}
      <div className="flex flex-col-reverse sm:flex-row gap-3 sm:justify-end">
        <Link to={profileLink} className="btn-secondary px-6">
          Huỷ bỏ
        </Link>
        <button type="submit" disabled={saving || isUploading} className="btn-primary px-8">
          {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {saveButtonText(saving, isUploading)}
        </button>
      </div>
    </form>
  );
};
