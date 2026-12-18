import React, { useEffect, useState } from 'react';
import { BarChart3 } from 'lucide-react';
import { api } from '../../../utils/api';
import { Page, PageInsights } from '../../../types';
import { AdminSection, ErrorState, MutedText } from '../../ui';

// Mục "Thống kê" của tab Quản trị: người theo dõi mới 14 ngày qua (biểu đồ cột), tổng tương tác và 3 bài nổi bật nhất.

const KPI: { key: keyof PageInsights['totals']; label: string }[] = [
  { key: 'followers', label: 'Người theo dõi' },
  { key: 'posts', label: 'Bài viết' },
  { key: 'reactions', label: 'Cảm xúc' },
  { key: 'comments', label: 'Bình luận' },
  { key: 'shares', label: 'Chia sẻ' },
];

interface PageInsightsSectionProps {
  page: Page;
}

export const PageInsightsSection: React.FC<PageInsightsSectionProps> = ({ page }) => {
  const [data, setData] = useState<PageInsights | null>(null);
  const [failed, setFailed] = useState(false);
  const load = async () => {
    setFailed(false);
    try {
      const insights = await api.get<PageInsights>(`/pages/${page.id}/insights`);
      setData(insights);
    } catch {
      setFailed(true);
    }
  };
  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- chỉ tải lại khi đổi trang; hàm load được tạo mới mỗi lần render
  }, [page.id]);

  if (failed) return <ErrorState title="Không tải được thống kê" onRetry={load} />;
  if (!data) return null;
  const peak = Math.max(1, ...data.followers.map((d) => d.count));

  return (
    <AdminSection icon={BarChart3} title="Thống kê trang">
      <dl className="grid grid-cols-2 sm:grid-cols-5 gap-3 mb-4">
        {KPI.map(({ key, label }) => (
          <div key={key} className="rounded-xl bg-slate-50 p-3 text-center">
            <dd className="text-xl font-bold text-slate-900" data-testid={`insight-${key}`}>
              {data.totals[key]}
            </dd>
            <dt className="text-[11px] text-slate-500">{label}</dt>
          </div>
        ))}
      </dl>

      <h4 className="text-sm font-semibold text-slate-700 mb-2">Người theo dõi mới 14 ngày qua: {data.newFollowers}</h4>
      <div className="flex items-end gap-1 h-24" role="img" aria-label={`Người theo dõi mới 14 ngày qua: ${data.newFollowers}`}>
        {data.followers.map((d) => (
          <div
            key={d.date}
            title={`${d.date}: ${d.count}`}
            className="flex-1 bg-blue-500/80 rounded-t"
            style={{ height: `${Math.max(4, (d.count / peak) * 100)}%`, opacity: d.count ? 1 : 0.25 }}
          />
        ))}
      </div>

      <h4 className="text-sm font-semibold text-slate-700 mt-4 mb-2">Bài viết nổi bật</h4>
      {data.topPosts.length === 0 ? (
        <MutedText>Trang chưa có bài viết nào.</MutedText>
      ) : (
        <ol className="space-y-1.5 text-sm">
          {data.topPosts.map((p, i) => (
            <li key={p.id} className="flex items-start gap-2">
              <span className="font-bold text-blue-600">{i + 1}.</span>
              <span className="min-w-0 flex-1 truncate">{p.content || '(bài chỉ có ảnh / video)'}</span>
              <span className="shrink-0 text-xs text-slate-500">
                {p.reactions} cảm xúc · {p.comments} bình luận · {p.shares} chia sẻ
              </span>
            </li>
          ))}
        </ol>
      )}
      {data.rating.count > 0 && (
        <p className="mt-3 text-xs text-slate-500">
          Điểm đánh giá: {data.rating.avg.toFixed(1)} / 5 ({data.rating.count} lượt)
        </p>
      )}
    </AdminSection>
  );
};
