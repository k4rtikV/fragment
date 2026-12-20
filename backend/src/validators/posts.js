import { z } from 'zod';
import { maxPostLength, textIssue } from '../../../shared/inputPolicy.js';
import { feedSortModes } from '../utils/feedSort.js';

const text = z
  .string()
  .superRefine((value, context) => {
    const message = textIssue(value, maxPostLength, { allowEmpty: true });
    if (message) context.addIssue({ code: 'custom', message });
  })
  .transform((value) => value.trim());

export const createPostSchema = z.strictObject({ text: text.default('') });

export const editPostSchema = z.strictObject({
  text,
  imageAction: z.enum(['keep', 'remove', 'replace']),
  version: z
    .union([z.number().int().nonnegative(), z.string().regex(/^\d+$/).transform(Number)])
    .pipe(z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)),
});

export const pageQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(20).default(10),
  cursor: z.string().min(1).max(160).optional(),
});

export const feedQuerySchema = pageQuerySchema.extend({
  sort: z.enum(feedSortModes).default('latest'),
});
