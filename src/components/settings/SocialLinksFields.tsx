import React from 'react';
import { SocialPlatform } from '../../types';
import { SOCIAL_PLATFORMS, SOCIAL_URL_MAX } from '../../utils/socialLinks';
import { FormField } from '../ui';

type Links = Record<SocialPlatform, string>;

interface SocialLinksFieldsProps {
  links: Links;
  onChange: (update: (old: Links) => Links) => void;
}

/** Khối "Liên kết mạng xã hội": mỗi mạng xã hội một ô nhập địa chỉ. */
export const SocialLinksFields: React.FC<SocialLinksFieldsProps> = ({ links, onChange }) => (
  <div className="card rounded-2xl p-5 sm:p-6 space-y-4">
    <h3 className="section-title">Liên kết mạng xã hội</h3>
    <div className="grid sm:grid-cols-2 gap-4">
      {SOCIAL_PLATFORMS.map((platform) => (
        <FormField
          key={platform.key}
          label={platform.label}
          icon={platform.icon}
          type="url"
          inputMode="url"
          placeholder={platform.placeholder}
          maxLength={SOCIAL_URL_MAX}
          value={links[platform.key]}
          onChange={(e) => {
            const value = e.target.value;
            onChange((old) => ({ ...old, [platform.key]: value }));
          }}
        />
      ))}
    </div>
    <p className="text-xs text-slate-500">Để trống nếu không muốn hiển thị. Liên kết phải bắt đầu bằng http:// hoặc https://.</p>
  </div>
);
