import { z } from 'zod';

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email({ error: 'Enter a valid email address.' }).max(254));

const passwordBytes = (value) => Buffer.byteLength(value, 'utf8') <= 256;

const signupPassword = z
  .string()
  .min(8, 'Use at least 8 characters.')
  .refine(passwordBytes, 'Password must be no longer than 256 bytes.');

export const signupSchema = z.strictObject({
  displayName: z.string().trim().min(1, 'Enter your display name.').max(60),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,24}$/, 'Use 3–24 letters, numbers, or underscores.'),
  email,
  password: signupPassword,
});

export const loginSchema = z.strictObject({
  email,
  password: z.string().min(1, 'Enter your password.').refine(passwordBytes),
});
