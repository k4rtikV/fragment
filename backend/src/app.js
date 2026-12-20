import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { rateLimit } from 'express-rate-limit';
import { databaseReady } from './config/database.js';
import multer from 'multer';
import { verifyOrigin } from './middleware/origin.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { createPostRouter } from './routes/postRoutes.js';
import { createNotificationRouter } from './routes/notificationRoutes.js';
import { createProfileRouter } from './routes/profileRoutes.js';
import { postRepository } from './services/postRepository.js';
import { createImageService } from './services/imageService.js';
import { userRepository } from './services/userRepository.js';
import { databaseUnavailable } from './utils/databaseErrors.js';
import { ApiError, errorBody } from './utils/apiError.js';

export function createApp({
  config,
  users = userRepository,
  posts = postRepository,
  media = createImageService(config.media),
  ready = databaseReady,
}) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);
  app.use(helmet());
  app.use('/api', (_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });
  app.use(cors({ origin: config.frontendOrigin, credentials: true }));
  app.use(verifyOrigin(config.frontendOrigin));
  app.get('/api/health', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ status: 'ok', service: 'fragment-api' });
  });

  // Liveness and readiness have separate meanings; a disconnected DB is not ready.
  app.get('/api/ready', (_request, response) => {
    if (!ready()) {
      return response.status(503).json({ status: 'unavailable', service: 'fragment-api' });
    }
    response.json({ status: 'ready', service: 'fragment-api' });
  });

  // Bound malformed requests and invalid sessions before parsing/authentication.
  app.use(
    '/api',
    rateLimit({
      windowMs: 60_000,
      limit: 300,
      standardHeaders: 'draft-8',
      legacyHeaders: false,
      handler: (_request, response) =>
        response
          .status(429)
          .json(errorBody('RATE_LIMITED', 'Too many requests. Please try again later.')),
    }),
  );
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());

  app.use('/api/auth', createAuthRouter({ config, users }));
  app.use('/api/posts', createPostRouter({ config, users, posts, media }));
  app.use('/api/users', createProfileRouter({ config, users, posts }));
  app.use('/api/notifications', createNotificationRouter({ config, users, posts }));

  app.use((_request, response) => {
    response.status(404).json(errorBody('NOT_FOUND', 'Route not found.'));
  });

  app.use((error, request, response, next) => {
    if (response.headersSent) {
      return next(error);
    }

    if (error instanceof ApiError) {
      return response.status(error.status).json(errorBody(error.code, error.message, error.fields));
    }

    if (error instanceof multer.MulterError) {
      if (error.code === 'LIMIT_FILE_SIZE') {
        return response
          .status(413)
          .json(errorBody('IMAGE_TOO_LARGE', 'Images may be at most 3 MB.'));
      }
      return response.status(400).json(errorBody('INVALID_UPLOAD', 'Invalid image attachment.'));
    }

    if (error.type === 'entity.parse.failed') {
      return response.status(400).json(errorBody('INVALID_JSON', 'Invalid JSON request body.'));
    }

    if (['charset.unsupported', 'encoding.unsupported'].includes(error.type)) {
      return response
        .status(415)
        .json(errorBody('UNSUPPORTED_CONTENT_TYPE', 'Unsupported request encoding.'));
    }

    if (error.type === 'entity.too.large') {
      return response
        .status(413)
        .json(errorBody('PAYLOAD_TOO_LARGE', 'Request body is too large.'));
    }

    if (databaseUnavailable(error)) {
      console.warn('Database temporarily unavailable:', error.name);
      response.set('Cache-Control', 'no-store');
      const message = ['GET', 'HEAD'].includes(request.method)
        ? 'Database temporarily unavailable. Try again shortly.'
        : 'Database temporarily unavailable. Refresh before retrying; the change may have been saved.';
      return response.status(503).json(errorBody('DATABASE_UNAVAILABLE', message));
    }

    // Avoid logging complete request bodies or error objects containing credentials.
    console.error('Unhandled API error:', error?.name ?? 'UnknownError');
    return response.status(500).json(errorBody('INTERNAL_ERROR', 'Something went wrong.'));
  });

  return app;
}
