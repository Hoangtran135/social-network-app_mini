import React, { useState } from 'react';
import { Flag, Plus } from 'lucide-react';
import { Page } from '../types';
import { useCommunityList } from '../hooks/useCommunityList';
import { CreatePageModal } from '../components/page/CreatePageModal';
import { PageGrid } from '../components/page/PageCard';
import { CommunityToolbar, ScopeTab, TopicFilterBar } from '../components/common/CommunityUi';
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from '../components/ui';

// Trang danh sách Trang / fanpage (/pages): "Trang của tôi" (mình quản trị), "Đang theo dõi", "Khám phá"; tìm theo tên; tạo trang mới.

type Scope = 'mine' | 'following' | 'discover';

const TABS: ScopeTab<Scope>[] = [
  { id: 'discover', label: 'Khám phá' },
  { id: 'following', label: 'Đang theo dõi' },
  { id: 'mine', label: 'Trang của tôi' },
];

/** Câu thông báo khi danh sách trống, tuỳ theo đang tìm kiếm, lọc chủ đề hay đứng ở tab nào. */
function emptyTitle(scope: Scope, query: string, topic: string) {
  if (query) return `Không tìm thấy trang "${query}"`;
  if (topic) return 'Chưa có trang nào thuộc chủ đề này';
  if (scope === 'mine') return 'Bạn chưa quản trị trang nào';
  if (scope === 'following') return 'Bạn chưa theo dõi trang nào';
  return 'Chưa có trang nào để khám phá';
}

export const PagesPage: React.FC = () => {
  const [scope, setScope] = useState<Scope>('discover');
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [creating, setCreating] = useState(false);
  const { rest, suggested, failed, reload } = useCommunityList<Page>('pages', scope, query, topic);

  const isEmpty = rest !== null && rest.length === 0 && suggested.length === 0;
  const showCreateHint = scope === 'mine' && !query; // tab "Trang của tôi" mà trống → mời tạo trang đầu tiên

  return (
    <div className="page-wide">
      <PageHeader icon={Flag} iconColor="bg-rose-50 text-rose-600" title="Trang" subtitle="Theo dõi thương hiệu, cộng đồng và người nổi tiếng">
        <button onClick={() => setCreating(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> Tạo trang
        </button>
      </PageHeader>

      <CommunityToolbar tabs={TABS} scope={scope} onScopeChange={setScope} query={query} onQueryChange={setQuery} searchLabel="Tìm trang" />
      <TopicFilterBar value={topic} onChange={setTopic} />

      {suggested.length > 0 && (
        <section aria-label="Trang gợi ý cho bạn" className="mb-6">
          <h2 className="section-title mb-3">Gợi ý cho bạn</h2>
          <PageGrid pages={suggested} />
        </section>
      )}

      {failed && <ErrorState title="Không tải được danh sách trang" onRetry={reload} />}
      {!failed && rest === null && <ListSkeleton count={4} />}
      {isEmpty && (
        <EmptyState
          icon={Flag}
          title={emptyTitle(scope, query, topic)}
          description={showCreateHint ? 'Tạo trang cho thương hiệu, cửa hàng hay cộng đồng của bạn.' : undefined}
        >
          {showCreateHint && (
            <button onClick={() => setCreating(true)} className="btn-primary">
              Tạo trang đầu tiên
            </button>
          )}
        </EmptyState>
      )}
      {rest !== null && rest.length > 0 && <PageGrid pages={rest} />}

      {creating && <CreatePageModal onClose={() => setCreating(false)} />}
    </div>
  );
};
