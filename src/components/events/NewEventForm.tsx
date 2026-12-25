import React, { useState } from 'react';
import { CalendarPlus } from 'lucide-react';
import { AdminSection, FormField } from '../ui';

/** Dữ liệu gửi lên server khi tạo sự kiện. Không chọn giờ kết thúc thì không có endsAt. */
export interface NewEventData {
  title: string;
  description: string;
  location: string;
  startsAt: string;
  endsAt?: string;
}

const EMPTY_FORM = { title: '', startsAt: '', endsAt: '', location: '', description: '' };

interface NewEventFormProps {
  busy: boolean;
  onSubmit: (data: NewEventData) => void;
  onCancel: () => void;
}

/** Form "Sự kiện mới" (chỉ người quản lý nhóm / trang thấy): tên, giờ bắt đầu / kết thúc, địa điểm, mô tả. */
export const NewEventForm: React.FC<NewEventFormProps> = ({
  busy,
  onSubmit,
  onCancel,
}) => {
  const [form, setForm] = useState(EMPTY_FORM);
  const canSubmit = !!form.title.trim() && !!form.startsAt;

  /** Đổi một ô, giữ nguyên các ô khác. */
  const setField = (key: keyof typeof EMPTY_FORM, value: string) => setForm({ ...form, [key]: value });

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    // Ô chọn ngày giờ trả về giờ địa phương → đổi sang dạng chuẩn ISO để server hiểu đúng múi giờ
    const data: NewEventData = {
      title: form.title.trim(),
      description: form.description.trim(),
      location: form.location.trim(),
      startsAt: new Date(form.startsAt).toISOString(),
    };
    if (form.endsAt) data.endsAt = new Date(form.endsAt).toISOString();
    onSubmit(data);
  };

  return (
    <AdminSection icon={CalendarPlus} title="Sự kiện mới">
      <form onSubmit={submit} className="space-y-3">
        <FormField label="Tên sự kiện" required maxLength={100} value={form.title} onChange={(e) => setField('title', e.target.value)} />
        <div className="grid sm:grid-cols-2 gap-3">
          <FormField
            label="Bắt đầu"
            type="datetime-local"
            required
            value={form.startsAt}
            onChange={(e) => setField('startsAt', e.target.value)}
          />
          <FormField
            label="Kết thúc (không bắt buộc)"
            type="datetime-local"
            value={form.endsAt}
            onChange={(e) => setField('endsAt', e.target.value)}
          />
        </div>
        <FormField
          label="Địa điểm"
          maxLength={200}
          value={form.location}
          onChange={(e) => setField('location', e.target.value)}
          placeholder="VD: Quán cà phê Góc Phố hoặc liên kết họp online"
        />
        <textarea
          rows={3}
          maxLength={2000}
          value={form.description}
          onChange={(e) => setField('description', e.target.value)}
          placeholder="Mô tả (không bắt buộc)"
          aria-label="Mô tả sự kiện"
          className="input resize-none"
        />
        <div className="flex gap-2">
          <button type="submit" disabled={busy || !canSubmit} className="btn-primary">
            Tạo sự kiện
          </button>
          <button type="button" onClick={onCancel} className="btn-secondary">
            Huỷ
          </button>
        </div>
      </form>
    </AdminSection>
  );
};
