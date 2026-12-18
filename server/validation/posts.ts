import { z } from 'zod';
import { SIGNAL_TYPES } from '../models/Signal';
import { text, url, postPrivacy, id, topicId } from './fields';

// Luật cho bài viết, thăm dò ý kiến, bình luận, story, reel và tín hiệu hành vi.

/** Thăm dò ý kiến gắn vào bài: 2–6 lựa chọn, chọn một hoặc nhiều, có thể giới hạn thời gian (giờ). */
export const pollInput = z.object({
  options: z.array(text(100).min(1)).min(2).max(6),
  multiple: z.boolean().default(false),
  durationHours: z.number().int().min(1).max(24 * 30).optional(),
});
export const voteSchema = z.object({ options: z.array(z.number().int().min(0).max(5)).max(6) });

export const createPostSchema = z.object({
  content: text(10000).default(''),
  images: z.array(url).max(20).optional(),
  video: url.optional(),
  privacy: postPrivacy.default('public'),
  feeling: text(100).optional(),
  location: text(200).optional(),
  wallOwnerId: id.optional(),
  taggedUserIds: z.array(id).max(50).optional(),
  topics: z.array(topicId).max(3).optional(),
  poll: pollInput.optional(),
});
export const updatePostSchema = z.object({
  topics: z.array(topicId).max(3).optional(),
  content: text(10000).optional(),
  privacy: postPrivacy.optional(),
  feeling: text(100).optional(),
  images: z.array(url).max(20).optional(),
  video: url.optional(),
  location: text(200).optional(),
});
export const reactPostSchema = z.object({ type: z.enum(['like', 'love', 'haha', 'wow', 'sad', 'angry']) });
export const sharePostSchema = z.object({ message: text(2000).optional() });

/** Chủ bài ghim / bỏ ghim một bình luận */
export const pinCommentSchema = z.object({ commentId: id });

export const createCommentSchema = z.object({
  postId: id,
  content: text(3000).default(''),
  image: url.optional(),
  parentId: id.optional(),
  taggedUserIds: z.array(id).max(50).optional(),
});
export const updateCommentSchema = z.object({ content: text(3000) });
export const STORY_EMOJIS = ['❤️', '🔥', '👏', '😮', '😂'] as const;
export const reactStorySchema = z.object({ emoji: z.enum(STORY_EMOJIS) });
export const createStorySchema = z.object({
  type: z.enum(['image', 'text']),
  mediaUrl: url.optional(),
  textContent: text(500).optional(),
  backgroundGradient: z.string().max(200).optional(),
  privacy: z.enum(['public', 'friends']).default('public'),
});

export const createReelSchema = z.object({
  video: url.min(1),
  caption: text(300).default(''),
  privacy: z.enum(['public', 'friends']).default('public'),
});

export const signalsSchema = z.object({
  events: z.array(z.object({ postId: id, type: z.enum(SIGNAL_TYPES), ms: z.number().int().min(0).max(600_000).optional() })).min(1).max(50),
});
