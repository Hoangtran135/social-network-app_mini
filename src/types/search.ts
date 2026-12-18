import type { User } from './user';
import type { Group } from './group';
import type { Page } from './page';
import type { Post } from './post';

// Kết quả tìm kiếm tổng hợp.

export interface SearchResults {
  query: string;
  people: { user: User; reasons: string[] }[];
  groups: { group: Group; reasons: string[] }[];
  pages: { page: Page; reasons: string[] }[];
  posts: { post: Post; reasons: string[] }[];
}
