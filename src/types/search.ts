import type { User } from './user';
import type { Group, GroupEvent } from './group';
import type { Page } from './page';
import type { Post } from './post';

// Kết quả tìm kiếm tổng hợp.

export interface SearchResults {
  query: string;
  people: { user: User; reasons: string[] }[];
  groups: { group: Group; reasons: string[] }[];
  pages: { page: Page; reasons: string[] }[];
  posts: { post: Post; reasons: string[] }[];
  videos: { post: Post; reasons: string[] }[]; // chỉ có khi tìm type=videos
  events: EventSearchResult[];
}

/** Một sự kiện trong kết quả tìm kiếm, kèm nơi tổ chức (nhóm hoặc trang). */
export interface EventSearchResult {
  event: GroupEvent;
  owner: { type: 'group' | 'page'; id: string; name: string; avatar?: string };
  reasons: string[];
}
