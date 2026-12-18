import { z } from 'zod';
import { REPORT_TARGETS, REPORT_REASONS } from '../models/Report';
import { id, text } from './fields';

// Luật cho báo cáo vi phạm và khu quản trị hệ thống.

export const createReportSchema = z.object({
  targetType: z.enum(REPORT_TARGETS),
  targetId: id,
  reason: z.enum(REPORT_REASONS),
  description: text(1000).default(''),
});
export const banUserSchema = z.object({ banned: z.boolean(), reason: text(500).default('') });
export const setUserRoleSchema = z.object({ role: z.enum(['user', 'admin']) });
export const handleReportSchema = z.object({
  status: z.enum(['resolved', 'dismissed']),
  note: text(500).default(''),
  removeContent: z.boolean().default(false),
});
export const announcementSchema = z.object({ title: text(100).min(1), message: text(1000).min(1), type: z.enum(['info', 'warning', 'alert']).default('info') });
