import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createAuthentication } from '../middleware/authenticate.js';
import { createBookmarkController } from '../controllers/bookmarkController.js';
import { createProfileController } from '../controllers/profileController.js';
import { errorBody } from '../utils/apiError.js';

export function createProfileRouter({ config, users, posts }) {
  const router = Router();
  const auth = createAuthentication({ config, users });
  const controller = createProfileController({ users, posts });
  const bookmarks = createBookmarkController({ users, posts });
  const readLimit = rateLimit({
    windowMs: 60_000,
    limit: 60,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) =>
      response
        .status(429)
        .json(errorBody('RATE_LIMITED', 'Too many requests. Please try again later.')),
  });

  router.get('/me/bookmarks', readLimit, auth.required, bookmarks.list);
  router.get('/:username', readLimit, controller.get);
  router.get('/:username/posts', readLimit, auth.optional, controller.listPosts);

  return router;
}
