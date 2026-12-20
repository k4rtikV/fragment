import { z } from 'zod';

const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  PORT: z.coerce.number().int().min(1).max(65535).default(5000),
  FRONTEND_ORIGIN: z
    .url()
    .transform((value) => new URL(value))
    .refine((url) => ['http:', 'https:'].includes(url.protocol), 'Use an HTTP(S) origin.')
    .refine(
      (url) => url.pathname === '/' && !url.search && !url.hash && !url.username && !url.password,
      'Use only the frontend origin.',
    )
    .transform((url) => url.origin),
  MONGODB_URI: z
    .string()
    .min(1)
    .refine((value) => /^mongodb(?:\+srv)?:\/\//.test(value), 'Use a MongoDB connection URI.'),
  JWT_SECRET: z.string().refine((value) => Buffer.byteLength(value, 'utf8') >= 32, {
    message: 'Use a randomly generated secret of at least 32 bytes.',
  }),
  TRUST_PROXY_HOPS: z.coerce.number().int().min(0).max(5).optional(),
  CLOUDINARY_CLOUD_NAME: z.string().trim().optional(),
  CLOUDINARY_API_KEY: z.string().trim().optional(),
  CLOUDINARY_API_SECRET: z.string().trim().optional(),
});

export function loadConfig(env = process.env) {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    // Do not print raw environment values or connection credentials.
    const invalidFields = parsed.error.issues.map((issue) => issue.path.join('.'));
    throw new Error(`Invalid or missing environment settings: ${invalidFields.join(', ')}`);
  }

  const values = parsed.data;
  const isProduction = values.NODE_ENV === 'production';

  if (isProduction && !values.FRONTEND_ORIGIN.startsWith('https://')) {
    throw new Error('FRONTEND_ORIGIN must use HTTPS in production.');
  }

  const mediaFields = [
    values.CLOUDINARY_CLOUD_NAME,
    values.CLOUDINARY_API_KEY,
    values.CLOUDINARY_API_SECRET,
  ];
  if ((isProduction || mediaFields.some(Boolean)) && !mediaFields.every(Boolean)) {
    throw new Error(
      'Invalid or missing environment settings: CLOUDINARY credentials must all be set.',
    );
  }

  return {
    media: mediaFields.every(Boolean)
      ? { cloudName: mediaFields[0], apiKey: mediaFields[1], apiSecret: mediaFields[2] }
      : null,
    port: values.PORT,
    isProduction,
    frontendOrigin: values.FRONTEND_ORIGIN,
    mongoUri: values.MONGODB_URI,
    jwtSecret: values.JWT_SECRET,
    trustProxyHops: values.TRUST_PROXY_HOPS ?? (isProduction ? 1 : 0),
  };
}
