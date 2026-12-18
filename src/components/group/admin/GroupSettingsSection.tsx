import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Settings, Trash2 } from 'lucide-react';
import { api } from '../../../utils/api';
import { Group } from '../../../types';
import { useConfirm } from '../../../context/ConfirmDialogContext';
import { useManageAction } from '../../../hooks/useManageAction';
import { AdminSection, FormField } from '../../ui';
import { TopicField } from '../../common/TopicPicker';
import { AvatarCoverPicker } from '../../common/AvatarCoverPicker';

// Mục "Cài đặt nhóm" của tab Quản trị nhóm: tên, mô tả, ảnh, quyền riêng tư (chỉ chủ nhóm), nội quy, câu hỏi, duyệt bài; xoá nhóm (chỉ chủ nhóm).

interface GroupSettingsProps {
  group: Group;
  reload: () => void;
}

export const GroupSettings: React.FC<GroupSettingsProps> = ({ group, reload }) => {
  const navigate = useNavigate();
  const confirm = useConfirm();
  const isOwner = group.myRole === 'owner';
  const [form, setForm] = useState({
    name: group.name,
    description: group.description,
    privacy: group.privacy,
    rules: group.rules.join('\n'),
    questions: [0, 1, 2].map((i) => group.joinQuestions[i] || ''),
    postApproval: group.postApproval,
    topics: group.topics ?? [],
    avatar: group.avatar || '',
    cover: group.cover || '',
  });
  /** Sửa một ô của form, giữ nguyên các ô khác. Ví dụ: set('name', 'Nhóm mới'). */
  const set = <K extends keyof typeof form>(key: K, value: (typeof form)[K]) => setForm((f) => ({ ...f, [key]: value }));
  /** Sửa câu hỏi thứ i, giữ nguyên các câu còn lại. */
  const setQuestion = (i: number, text: string) => set('questions', form.questions.map((old, j) => (j === i ? text : old)));
  const { act, busy } = useManageAction(reload);

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (form.name.trim().length < 2) return;
    const changes: Record<string, unknown> = {
      name: form.name.trim(),
      description: form.description.trim(),
      rules: form.rules.split('\n').map((rule) => rule.trim()).filter(Boolean).slice(0, 10), // mỗi dòng một điều, tối đa 10 điều
      joinQuestions: form.questions.map((question) => question.trim()).filter(Boolean), // bỏ các câu để trống
      postApproval: form.postApproval,
      topics: form.topics,
      avatar: form.avatar || undefined,
      cover: form.cover || undefined,
    };
    if (isOwner) changes.privacy = form.privacy; // chỉ chủ nhóm được đổi quyền riêng tư
    act(() => api.patch(`/groups/${group.id}`, changes), 'Đã lưu cài đặt nhóm.');
  };

  /** Xoá nhóm (chỉ chủ nhóm): hỏi lại cho chắc, xoá xong thì về trang danh sách nhóm. */
  const deleteGroup = async () => {
    const sure = await confirm(`Xoá nhóm "${group.name}"? Toàn bộ bài viết và thành viên sẽ bị xoá vĩnh viễn.`);
    if (!sure) return;
    const deleted = await act(() => api.delete(`/groups/${group.id}`), 'Đã xoá nhóm.');
    if (deleted) navigate('/groups');
  };

  return (
    <AdminSection icon={Settings} title="Cài đặt nhóm">
      <form onSubmit={save} className="space-y-4">
        <AvatarCoverPicker
          name={form.name || group.name}
          avatar={form.avatar}
          avatarButtonText="Đổi ảnh nhóm"
          onAvatarChange={(url) => set('avatar', url)}
          onCoverChange={(url) => set('cover', url)}
        />
        <FormField label="Tên nhóm" required maxLength={80} value={form.name} onChange={(e) => set('name', e.target.value)} />
        <div>
          <label htmlFor="gs-desc" className="field-label block mb-1.5">
            Mô tả
          </label>
          <textarea
            id="gs-desc"
            rows={3}
            maxLength={1000}
            value={form.description}
            onChange={(e) => set('description', e.target.value)}
            className="input resize-none"
          />
        </div>
        <div>
          <label htmlFor="gs-privacy" className="field-label block mb-1.5">
            Quyền riêng tư
          </label>
          <select
            id="gs-privacy"
            value={form.privacy}
            disabled={!isOwner}
            onChange={(e) => set('privacy', e.target.value as Group['privacy'])}
            className="input"
          >
            <option value="public">Công khai — ai cũng xem được bài viết</option>
            <option value="private">Riêng tư — chỉ thành viên xem được bài viết</option>
          </select>
          {!isOwner && <p className="text-xs text-slate-400 mt-1">Chỉ chủ nhóm mới đổi được quyền riêng tư.</p>}
        </div>
        <div>
          <label htmlFor="gs-rules" className="field-label block mb-1.5">
            Nội quy (mỗi dòng một điều)
          </label>
          <textarea id="gs-rules" rows={4} value={form.rules} onChange={(e) => set('rules', e.target.value)} className="input resize-none" />
        </div>
        <TopicField label="Chủ đề của nhóm" value={form.topics} onChange={(ids) => set('topics', ids)} />
        <fieldset className="space-y-2">
          <legend className="field-label mb-1.5">Câu hỏi khi xin vào nhóm (tối đa 3)</legend>
          {form.questions.map((q, i) => (
            <input
              key={i}
              value={q}
              maxLength={150}
              aria-label={`Câu hỏi ${i + 1}`}
              onChange={(e) => setQuestion(i, e.target.value)}
              placeholder={`Câu hỏi ${i + 1} (không bắt buộc)`}
              className="input"
            />
          ))}
        </fieldset>
        <label className="flex items-center gap-3 text-sm text-slate-700">
          <input type="checkbox" checked={form.postApproval} onChange={(e) => set('postApproval', e.target.checked)} />
          <span className="font-semibold">Duyệt bài trước khi đăng</span>
        </label>
        <div className="flex flex-wrap gap-2 justify-between">
          <button type="submit" disabled={busy || form.name.trim().length < 2} className="btn-primary">
            Lưu thay đổi
          </button>
          {isOwner && (
            <button type="button" disabled={busy} onClick={deleteGroup} className="btn-secondary !text-rose-600 hover:!bg-rose-50">
              <Trash2 className="w-4 h-4" /> Xoá nhóm
            </button>
          )}
        </div>
      </form>
    </AdminSection>
  );
};
