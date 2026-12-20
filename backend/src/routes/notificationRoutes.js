import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createAuthentication } from '../middleware/authenticate.js';
import { createNotificationController } from '../controllers/notificationController.js';
import { errorBody } from '../utils/apiError.js';

export function createNotificationRouter({ config, users, posts }) {
  const router = Router();
  const auth = createAuthentication({ config, users });
  const controller = createNotificationController({ users, posts });
  const options = {
    windowMs: 60_000,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    keyGenerator: (request) => String(request.auth.user._id),
    handler: (_request, response) =>
      response
        .status(429)
        .json(errorBody('RATE_LIMITED', 'Too many requests. Please try again later.')),
  };
  const readLimit = rateLimit({ ...options, limit: 60 });
  const writeLimit = rateLimit({ ...options, limit: 40 });

  router.get('/', auth.required, readLimit, controller.list);
  router.put('/read-all', auth.required, writeLimit, controller.markAllRead);
  router.put('/:postId/:type/:id/read', auth.required, writeLimit, controller.markRead);
  return router;
}
