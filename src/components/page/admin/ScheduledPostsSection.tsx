import React, { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { api } from '../../../utils/api';
import { formatDateTime } from '../../../utils/adminLabels';
import { Page, ScheduledPost } from '../../../types';
import { useConfirm } from '../../../context/ConfirmDialogContext';
import { useManageAction } from '../../../hooks/useManageAction';
import { AdminSection, ErrorState } from '../../ui';

// Mục "Bài hẹn giờ" của tab Quản trị (chủ trang, quản trị viên, biên tập viên):
// viết bài + chọn giờ đăng; danh sách bài đang chờ với nút "Đăng ngay" và "Huỷ". Đến giờ server tự đăng.

interface ScheduledPostsSectionProps {
  page: Page;
}

/** Giá trị cho ô datetime-local (giờ địa phương, dạng "2026-12-26T09:30"): mặc định 1 giờ nữa. */
function inOneHour(now = new Date()) {
  const later = new Date(now.getTime() + 3_600_000);
  later.setSeconds(0, 0);
  const local = new Date(later.getTime() - later.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 16);
}

export const ScheduledPostsSection: React.FC<ScheduledPostsSectionProps> = ({ page }) => {
  const confirm = useConfirm();
  const [posts, setPosts] = useState<ScheduledPost[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [content, setContent] = useState('');
  const [publishAt, setPublishAt] = useState(inOneHour);
  const path = `/pages/${page.id}/scheduled`;

  const load = async () => {
    setFailed(false);
    try {
      const data = await api.get<{ posts: ScheduledPost[] }>(path);
      setPosts(data.posts);
    } catch {
      setFailed(true);
    }
  };
  const { act, busy } = useManageAction(load);

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi sang trang khác
  }, [page.id]);

  const schedule = async (e: React.FormEvent) => {
    e.preventDefault();
    // Ô chọn ngày giờ trả về giờ địa phương → đổi sang ISO để server hiểu đúng múi giờ
    const body = { content: content.trim(), publishAt: new Date(publishAt).toISOString() };
    const done = `Đã hẹn đăng lúc ${formatDateTime(body.publishAt)}.`;
    if (await act(() => api.post(path, body), done)) setContent('');
  };

  const cancel = async (post: ScheduledPost) => {
    if (!(await confirm('Huỷ bài hẹn giờ này? Nội dung bài sẽ bị xoá.'))) return;
    act(() => api.delete(`${path}/${post.id}`), 'Đã huỷ bài hẹn giờ.');
  };

  const publishNow = (post: ScheduledPost) => act(() => api.post(`${path}/${post.id}/publish`), 'Đã đăng bài lên trang.');

  return (
    <AdminSection icon={Clock} title="Bài hẹn giờ" count={posts?.length ?? 0}>
      <form onSubmit={schedule} className="space-y-2">
        <label htmlFor="scheduled-content" className="sr-only">
          Nội dung bài hẹn giờ
        </label>
        <textarea
          id="scheduled-content"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={3}
          maxLength={5000}
          placeholder={`Viết bài sẽ đăng với tư cách ${page.name}...`}
          className="input resize-none"
        />
        <div className="flex flex-wrap items-end gap-2">
          <div>
            <label htmlFor="scheduled-at" className="field-label block mb-1.5">
              Thời gian đăng
            </label>
            <input
              id="scheduled-at"
              type="datetime-local"
              value={publishAt}
              onChange={(e) => setPublishAt(e.target.value)}
              className="input !w-auto"
            />
          </div>
          <button type="submit" disabled={busy || !content.trim() || !publishAt} className="btn-primary">
            Hẹn giờ đăng
          </button>
        </div>
        <p className="text-xs text-slate-500">Hẹn sau ít nhất 5 phút và trong vòng 30 ngày.</p>
      </form>

      {failed && <ErrorState title="Không tải được bài hẹn giờ" onRetry={load} />}
      {posts?.length === 0 && <p className="mt-3 text-sm text-slate-400">Chưa có bài nào đang chờ đăng.</p>}
      <ul className="mt-3 divide-y divide-slate-100" aria-label="Bài đang chờ đăng">
        {posts?.map((post) => (
          <li key={post.id} className="py-3 flex flex-wrap items-start gap-3">
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-blue-700">
                <Clock className="w-3.5 h-3.5 inline -mt-0.5" /> {formatDateTime(post.publishAt)}
                {post.author && <span className="font-normal text-slate-500"> · {post.author.name} hẹn</span>}
              </p>
              <p className="mt-1 text-sm text-slate-800 whitespace-pre-line line-clamp-3 break-words">
                {post.content || '(Bài chỉ có ảnh / video / bình chọn)'}
              </p>
            </div>
            <div className="flex gap-2 shrink-0">
              <button disabled={busy} onClick={() => publishNow(post)} className="btn-primary btn-sm">
                Đăng ngay
              </button>
              <button disabled={busy} onClick={() => cancel(post)} className="btn-secondary btn-sm">
                Huỷ
              </button>
            </div>
          </li>
        ))}
      </ul>
    </AdminSection>
  );
};
