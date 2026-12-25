import React, { useState } from 'react';
import { UsersRound, Plus } from 'lucide-react';
import { Group } from '../types';
import { useCommunityList } from '../hooks/useCommunityList';
import { CreateGroupModal } from '../components/group/CreateGroupModal';
import { GroupGrid } from '../components/group/GroupCard';
import { GroupInvites } from '../components/group/GroupInvites';
import { CommunityToolbar, ScopeTab, TopicFilterBar } from '../components/common/CommunityUi';
import { EmptyState, ErrorState, ListSkeleton, PageHeader } from '../components/ui';

// Trang danh sách nhóm (/groups): lời mời vào nhóm (nếu có), tab "Nhóm của tôi" và "Khám phá" (nhóm chưa tham gia),
// tìm theo tên, nút tạo nhóm mới.

type Scope = 'mine' | 'discover';

const TABS: ScopeTab<Scope>[] = [
  { id: 'mine', label: 'Nhóm của tôi' },
  { id: 'discover', label: 'Khám phá' },
];

/** Tiêu đề khi danh sách nhóm trống: đang tìm theo tên / đang lọc theo chủ đề / tab "Nhóm của tôi" / tab "Khám phá". */
function emptyTitle(query: string, topic: string, scope: Scope) {
  if (query) return `Không tìm thấy nhóm "${query}"`;
  if (topic) return 'Chưa có nhóm nào thuộc chủ đề này';
  if (scope === 'mine') return 'Bạn chưa tham gia nhóm nào';
  return 'Chưa có nhóm nào để khám phá';
}

export const GroupsPage: React.FC = () => {
  const [scope, setScope] = useState<Scope>('mine');
  const [query, setQuery] = useState('');
  const [topic, setTopic] = useState('');
  const [creating, setCreating] = useState(false);
  const { rest, suggested, failed, reload } = useCommunityList<Group>('groups', scope, query, topic);

  const isEmpty = rest !== null && rest.length === 0 && suggested.length === 0;
  const showExploreHint = scope === 'mine' && !query; // tab "Nhóm của tôi" mà trống → gợi ý đi khám phá

  return (
    <div className="page-wide">
      <PageHeader icon={UsersRound} iconColor="bg-violet-50 text-violet-600" title="Nhóm" subtitle="Giao lưu cùng những người chung sở thích">
        <button onClick={() => setCreating(true)} className="btn-primary">
          <Plus className="w-4 h-4" /> Tạo nhóm
        </button>
      </PageHeader>

      <GroupInvites onJoined={reload} />

      <CommunityToolbar tabs={TABS} scope={scope} onScopeChange={setScope} query={query} onQueryChange={setQuery} searchLabel="Tìm nhóm" />
      <TopicFilterBar value={topic} onChange={setTopic} />

      {suggested.length > 0 && (
        <section aria-label="Nhóm gợi ý cho bạn" className="mb-6">
          <h2 className="section-title mb-3">Gợi ý cho bạn</h2>
          <GroupGrid groups={suggested} />
        </section>
      )}

      {failed && <ErrorState title="Không tải được danh sách nhóm" onRetry={reload} />}
      {!failed && rest === null && <ListSkeleton count={4} />}
      {isEmpty && (
        <EmptyState
          icon={UsersRound}
          title={emptyTitle(query, topic, scope)}
          description={showExploreHint ? 'Tạo nhóm của riêng bạn hoặc khám phá các nhóm đang có.' : undefined}
        >
          {showExploreHint && (
            <button onClick={() => setScope('discover')} className="btn-primary">
              Khám phá nhóm
            </button>
          )}
        </EmptyState>
      )}
      {rest !== null && rest.length > 0 && <GroupGrid groups={rest} />}

      {creating && <CreateGroupModal onClose={() => setCreating(false)} />}
    </div>
  );
};
