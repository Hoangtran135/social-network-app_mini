import React, { useId } from 'react';
import { Gender, RelationshipStatus } from '../../types';
import { GENDER_LABELS, RELATIONSHIP_LABELS } from '../../utils/profileInfo';
import { FormField } from '../ui';

/** Các thông tin cá nhân sửa được trên trang sửa hồ sơ. */
export interface PersonalInfo {
  name: string;
  bio: string;
  workplace: string;
  education: string;
  location: string;
  website: string;
  birthDate: string;
  relationship: RelationshipStatus | '';
  gender: Gender | ''; // '' = tài khoản cũ chưa chọn
}

const LABEL = 'block text-xs font-semibold text-slate-600 uppercase tracking-wider mb-1.5';

interface PersonalInfoFieldsProps {
  username?: string;
  value: PersonalInfo;
  onChange: (update: (old: PersonalInfo) => PersonalInfo) => void;
}

/** Khối "Thông tin cá nhân": họ tên, nơi làm việc, học vấn, nơi sống, website, ngày sinh, giới tính, mối quan hệ, tiểu sử. */
export const PersonalInfoFields: React.FC<PersonalInfoFieldsProps> = ({ username, value, onChange }) => {
  const bioId = useId();
  const relationshipId = useId();
  const genderId = useId();
  const today = new Date().toISOString().slice(0, 10); // không cho chọn ngày sinh trong tương lai

  /** Đổi một mục, giữ nguyên các mục khác. */
  const setField = <K extends keyof PersonalInfo>(key: K, fieldValue: PersonalInfo[K]) => {
    onChange((old) => ({ ...old, [key]: fieldValue }));
  };

  /** Một ô nhập chữ bình thường. */
  const textField = (key: 'workplace' | 'education' | 'location' | 'website', label: string, placeholder: string) => (
    <FormField label={label} placeholder={placeholder} value={value[key]} onChange={(e) => setField(key, e.target.value)} />
  );

  return (
    <div className="card rounded-2xl p-5 sm:p-6 space-y-4">
      <h3 className="section-title">Thông tin cá nhân</h3>
      <div className="grid sm:grid-cols-2 gap-4">
        <FormField label="Họ và tên" required value={value.name} onChange={(e) => setField('name', e.target.value)} />
        <FormField label="Tên người dùng (không đổi được)" disabled value={`@${username}`} className="text-slate-400" />
        {textField('workplace', 'Nơi làm việc', 'VD: Kỹ sư tại FPT')}
        {textField('education', 'Học vấn', 'VD: Đại học Bách Khoa')}
        {textField('location', 'Nơi sống', 'VD: Hà Nội')}
        {textField('website', 'Website', 'https://...')}
        <FormField
          label="Ngày sinh"
          type="date"
          max={today}
          value={value.birthDate}
          onChange={(e) => setField('birthDate', e.target.value)}
        />
        <div>
          <label htmlFor={genderId} className={LABEL}>
            Giới tính
          </label>
          <select id={genderId} value={value.gender} onChange={(e) => setField('gender', e.target.value as Gender | '')} className="input">
            {value.gender === '' && <option value="">Chưa chọn</option>}
            {Object.entries(GENDER_LABELS).map(([gender, label]) => (
              <option key={gender} value={gender}>
                {label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label htmlFor={relationshipId} className={LABEL}>
            Tình trạng mối quan hệ
          </label>
          <select
            id={relationshipId}
            value={value.relationship}
            onChange={(e) => setField('relationship', e.target.value as RelationshipStatus | '')}
            className="input"
          >
            <option value="">Không hiển thị</option>
            {Object.entries(RELATIONSHIP_LABELS).map(([status, label]) => (
              <option key={status} value={status}>
                {label}
              </option>
            ))}
          </select>
        </div>
      </div>
      <p className="text-xs text-slate-500">Người khác chỉ thấy ngày và tháng sinh của bạn, không thấy năm sinh.</p>
      <div>
        <label htmlFor={bioId} className={LABEL}>
          Tiểu sử
        </label>
        <textarea
          id={bioId}
          rows={3}
          value={value.bio}
          onChange={(e) => setField('bio', e.target.value)}
          placeholder="Giới thiệu đôi nét về bạn..."
          className="input resize-none"
        />
      </div>
    </div>
  );
};
