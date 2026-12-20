import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createBookmarkController } from '../controllers/bookmarkController.js';
import { createEngagementController } from '../controllers/engagementController.js';
import { commentSchema } from '../validators/engagement.js';
import { createPostController } from '../controllers/postController.js';
import { createAuthentication } from '../middleware/authenticate.js';
import { admitUpload, parsePostUpload, validateImage } from '../middleware/postUpload.js';
import { validateBody } from '../middleware/validate.js';
import { errorBody } from '../utils/apiError.js';
import { createPostSchema, editPostSchema } from '../validators/posts.js';

export function createPostRouter({ config, users, posts, media }) {
  const router = Router();
  const auth = createAuthentication({ config, users });
  const controller = createPostController({ posts, media, users });
  const bookmarks = createBookmarkController({ users, posts });
  const engagement = createEngagementController({ posts });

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

  const engagementLimit = rateLimit({
    ...rateOptions,
    windowMs: 60_000,
    limit: 60,
    keyGenerator: (request) => String(request.auth.user._id),
  });
  const commentWriteLimit = rateLimit({
    ...rateOptions,
    windowMs: 60_000,
    limit: 20,
    keyGenerator: (request) => String(request.auth.user._id),
  });

  router.get('/', readLimit, auth.optional, controller.list);
  router.get('/:id', readLimit, auth.optional, controller.get);
  router.get('/:id/comments', readLimit, engagement.listComments);
  router.get('/:id/likes', readLimit, engagement.listLikes);
  router.put('/:id/bookmark', auth.required, engagementLimit, bookmarks.add);
  router.delete('/:id/bookmark', auth.required, engagementLimit, bookmarks.remove);
  router.put('/:id/like', auth.required, engagementLimit, engagement.like);
  router.delete('/:id/like', auth.required, engagementLimit, engagement.unlike);
  router.post(
    '/:id/comments',
    auth.required,
    engagementLimit,
    commentWriteLimit,
    validateBody(commentSchema),
    engagement.createComment,
  );
  router.delete(
    '/:id/comments/:commentId',
    auth.required,
    engagementLimit,
    engagement.deleteComment,
  );

  router.post(
    '/',
    auth.required,
    writeLimit,
    admitUpload,
    parsePostUpload,
    validateBody(createPostSchema),
    validateImage,
    controller.create,
  );
  router.patch(
    '/:id',
    auth.required,
    writeLimit,
    admitUpload,
    parsePostUpload,
    validateBody(editPostSchema),
    validateImage,
    controller.edit,
  );
  router.delete('/:id', auth.required, writeLimit, controller.remove);

  return router;
}
