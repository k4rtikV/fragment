import { z } from 'zod';
import { maxCommentLength, textIssue } from '../../../shared/inputPolicy.js';

export const commentSchema = z.strictObject({
  text: z
    .string()
    .superRefine((value, context) => {
      const message = textIssue(value, maxCommentLength);
      if (message) context.addIssue({ code: 'custom', message });
    })
    .transform((value) => value.trim()),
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
