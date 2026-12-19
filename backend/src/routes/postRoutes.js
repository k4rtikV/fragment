import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createPostController } from '../controllers/postController.js';
import { createAuthentication } from '../middleware/authenticate.js';
import { parsePostUpload, validateImage } from '../middleware/postUpload.js';
import { validateBody } from '../middleware/validate.js';
import { errorBody } from '../utils/apiError.js';
import { createPostSchema, editPostSchema } from '../validators/posts.js';

export function createPostRouter({ config, users, posts, media }) {
  const router = Router();
  const auth = createAuthentication({ config, users });
  const controller = createPostController({ posts, media });

  const rateOptions = {
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    handler: (_request, response) =>
      response
        .status(429)
        .json(errorBody('RATE_LIMITED', 'Too many requests. Please try again later.')),
  };

  const readLimit = rateLimit({ ...rateOptions, windowMs: 60_000, limit: 120 });
  const writeLimit = rateLimit({
    ...rateOptions,
    windowMs: 60 * 60 * 1000,
    limit: 30,
    keyGenerator: (request) => String(request.auth.user._id),
  });

  router.get('/', readLimit, controller.list);
  router.get('/:id', readLimit, controller.get);

  router.post(
    '/',
    auth.required,
    writeLimit,
    parsePostUpload,
    validateBody(createPostSchema),
    validateImage,
    controller.create,
  );
  router.patch(
    '/:id',
    auth.required,
    writeLimit,
    parsePostUpload,
    validateBody(editPostSchema),
    validateImage,
    controller.edit,
  );
  router.delete('/:id', auth.required, writeLimit, controller.remove);

  return router;
}
