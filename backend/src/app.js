import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

export function createApp({ frontendOrigin = process.env.FRONTEND_ORIGIN } = {}) {
  const app = express();

  app.disable('x-powered-by');
  app.use(helmet());
  if (frontendOrigin) {
    app.use(cors({ origin: frontendOrigin, credentials: true }));
  }
  app.use(express.json({ limit: '32kb' }));
  app.use(cookieParser());

  app.get('/api/health', (_request, response) => {
    response.set('Cache-Control', 'no-store');
    response.json({ status: 'ok', service: 'fragment-api' });
  });

  app.use((_request, response) => {
    response.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found.' } });
  });

  app.use((error, _request, response, next) => {
    if (response.headersSent) {
      return next(error);
    }

    if (error.type === 'entity.parse.failed') {
      return response
        .status(400)
        .json({ error: { code: 'INVALID_JSON', message: 'Invalid JSON request body.' } });
    }

    if (error.type === 'entity.too.large') {
      return response
        .status(413)
        .json({ error: { code: 'PAYLOAD_TOO_LARGE', message: 'Request body is too large.' } });
    }

    console.error('Unhandled API error:', error);
    return response
      .status(500)
      .json({ error: { code: 'INTERNAL_ERROR', message: 'Something went wrong.' } });
  });

  return app;
}
