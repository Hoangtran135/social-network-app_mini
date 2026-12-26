import { Story } from '../../types';
import { api } from '../../utils/api';
import { SocialStore } from './store';

// PHẦN STORY: tải thêm khi lướt tới cuối, đăng, xem (ghi nhận người đã xem), thả cảm xúc nhanh, xoá.
// Thứ tự story do server xếp sẵn (của mình → chưa xem → người thân thiết → mới), xem server/routes/stories/sortStories.ts.

export const STORIES_PER_PAGE = 20;

interface NewStoryData {
  type: 'image' | 'text';
  mediaUrl?: string;
  textContent?: string;
  backgroundGradient?: string;
  privacy: 'public' | 'friends';
}

export function storiesPart({ stories, setStories, hasMoreStories, setHasMoreStories, attempt, showToast }: SocialStore, myId?: string) {
  const replaceStory = (story: Story) => setStories((list) => list.map((s) => (s.id === story.id ? story : s)));

  return {
    stories,
    hasMoreStories,

    /** Tải trang story kế tiếp, nối vào cuối danh sách; trả về các story của trang đó (lỗi thì trả về danh sách rỗng, lướt lại sẽ thử tiếp). */
    loadMoreStories: async () => {
      try {
        const data = await api.get<{ stories: Story[]; hasMore: boolean }>(`/stories?limit=${STORIES_PER_PAGE}&skip=${stories.length}`);
        setStories((list) => {
          const loadedIds = new Set(list.map((story) => story.id));
          return [...list, ...data.stories.filter((story) => !loadedIds.has(story.id))];
        });
        setHasMoreStories(data.hasMore);
        return data.stories;
      } catch {
        return [];
      }
    },

    /** Trả về true khi đăng được, undefined khi lỗi (đã có toast). */
    createStory: (data: NewStoryData) =>
      attempt(async () => {
        const { story } = await api.post<{ story: Story }>('/stories', data);
        setStories((list) => [story, ...list]);
        showToast('Đã đăng Story mới!');
        return true;
      }, 'Không thể đăng Story.'),

    viewStory: async (storyId: string) => {
      try {
        const data = await api.post<{ story: Story }>(`/stories/${storyId}/view`);
        replaceStory(data.story);
      } catch {
        // lỗi thì bỏ qua: chỉ là ghi nhận lượt xem
      }
    },

    /** Thả cảm xúc nhanh lên story của người khác (cùng emoji thì bỏ, khác emoji thì đổi). Trả về true = vừa thả, false = vừa bỏ. */
    reactToStory: (storyId: string, emoji: string) =>
      attempt(async () => {
        const { story } = await api.post<{ story: Story }>(`/stories/${storyId}/react`, { emoji });
        replaceStory(story);
        return story.reactions?.some((r) => r.userId === myId) ?? false;
      }, 'Không thể thả cảm xúc.'),

    deleteStory: (storyId: string) =>
      attempt(async () => {
        await api.delete(`/stories/${storyId}`);
        setStories((list) => list.filter((s) => s.id !== storyId));
        showToast('Đã xoá Story!', 'info');
      }, 'Không thể xoá Story.'),
  };
}
