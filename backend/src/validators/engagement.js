import { z } from 'zod';
import { maxCommentLength } from '../utils/engagementLimits.js';

export const commentSchema = z.strictObject({
  text: z
    .string()
    .trim()
    .min(1, 'Write a comment.')
    .max(maxCommentLength, 'Comments may contain at most 500 characters.'),
});

export const commentsQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(30).default(20),
  cursor: z.string().min(1).max(160).optional(),
});

// User IDs are immutable, including for likes created before notifications.
export const likesQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(30).default(20),
  cursor: z
    .string()
    .regex(/^[a-f0-9]{24}$/i)
    .optional(),
});
