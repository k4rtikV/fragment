import { z } from 'zod';

const text = z.string().trim().max(1000, 'Posts may contain at most 1,000 characters.');

export const createPostSchema = z.strictObject({ text: text.default('') });

export const editPostSchema = z.strictObject({
  text,
  imageAction: z.enum(['keep', 'remove', 'replace']),
  version: z
    .union([z.number().int().nonnegative(), z.string().regex(/^\d+$/).transform(Number)])
    .pipe(z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER)),
});

export const feedQuerySchema = z.strictObject({
  limit: z.coerce.number().int().min(1).max(20).default(10),
  cursor: z.string().min(1).max(160).optional(),
});
