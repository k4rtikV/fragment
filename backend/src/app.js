import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { verifyOrigin } from './middleware/origin.js';
import { createAuthRouter } from './routes/authRoutes.js';
import { userRepository } from './services/userRepository.js';
import { ApiError, errorBody } from './utils/apiError.js';

export function createApp({ config, users = userRepository }) {
  const app = express();

  app.disable('x-powered-by');
  app.set('trust proxy', config.trustProxyHops);
  app.use(helmet());
  app.use(cors({ origin: config.frontendOrigin, credentials: true }));
  app.use(verifyOrigin(config.frontendOrigin));
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ status: 'ok', service: 'fragment-api' });
  });

  app.use('/api/auth', createAuthRouter({ config, users }));

  app.use((_request, response) => {
    response.status(404).json(errorBody('NOT_FOUND', 'Route not found.'));
  });

  app.use((error, _request, response, next) => {
    if (response.headersSent) {
      return next(error);
    }

    if (error instanceof ApiError) {
      return response.status(error.status).json(errorBody(error.code, error.message, error.fields));
    }

    if (error.type === 'entity.parse.failed') {
      return response.status(400).json(errorBody('INVALID_JSON', 'Invalid JSON request body.'));
    }

    if (error.type === 'entity.too.large') {
      return response
        .status(413)
        .json(errorBody('PAYLOAD_TOO_LARGE', 'Request body is too large.'));
    }

    // Avoid logging complete request bodies or error objects containing credentials.
    console.error('Unhandled API error:', error?.name ?? 'UnknownError');
    return response.status(500).json(errorBody('INTERNAL_ERROR', 'Something went wrong.'));
  });

  return app;
}
