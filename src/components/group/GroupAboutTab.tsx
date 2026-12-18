import React from 'react';
import { Group } from '../../types';

const PRIVACY_TEXT = {
  public: 'Công khai — ai cũng xem được bài viết; muốn đăng bài thì xin tham gia và chờ quản trị viên duyệt.',
  private: 'Riêng tư — chỉ thành viên xem được bài viết; người mới phải được quản trị viên duyệt.',
};

interface GroupAboutTabProps {
  group: Group;
}

/** Tab "Giới thiệu" của nhóm: mô tả, quyền riêng tư, nội quy, ngày tạo. (Cũng hiện bên trái tab Bài viết trên màn hình lớn.) */
export const GroupAboutTab: React.FC<GroupAboutTabProps> = ({ group }) => (
  <div className="card p-5 sm:p-6 space-y-5">
    <section>
      <h3 className="section-title mb-1">Giới thiệu</h3>
      <p className="text-sm text-slate-700 whitespace-pre-line break-words">{group.description || 'Nhóm chưa có mô tả.'}</p>
    </section>
    <section>
      <h3 className="section-title mb-1">Quyền riêng tư</h3>
      <p className="text-sm text-slate-700">{PRIVACY_TEXT[group.privacy]}</p>
    </section>
    <section>
      <h3 className="section-title mb-2">Nội quy nhóm</h3>
      {group.rules.length === 0 ? (
        <p className="text-sm text-slate-400">Nhóm chưa đặt nội quy.</p>
      ) : (
        <ol className="space-y-2 list-decimal pl-5 text-sm text-slate-700">
          {group.rules.map((rule, index) => (
            <li key={index} className="break-words">
              {rule}
            </li>
          ))}
        </ol>
      )}
    </section>
    <p className="text-xs text-slate-400">Tạo ngày {new Date(group.createdAt).toLocaleDateString('vi-VN')}</p>
  </div>
);
