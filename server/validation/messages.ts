import { z } from 'zod';
import { id, text, url } from './fields';

// Luật cho tin nhắn.

export const createConversationSchema = z.object({
  participantId: id.optional(),
  participantIds: z.array(id).max(100).optional(),
  name: text(150).optional(),
});
export const CHAT_THEME_COLORS = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#475569'] as const;
export const setThemeSchema = z.object({ color: z.enum(CHAT_THEME_COLORS) });
export const setNicknameSchema = z.object({ userId: id, nickname: text(60).optional().default('') });
export const sendMessageSchema = z.object({
  content: text(5000).default(''),
  attachments: z
    .array(z.object({ type: z.enum(['image', 'file']), url, name: z.string().max(300), size: z.string().max(50).optional() }))
    .max(10)
    .optional(),
});
export const sharePostToChatSchema = z.object({ postId: id, message: text(2000).optional() });
export const reactMessageSchema = z.object({ emoji: z.string().min(1).max(8).optional() });
