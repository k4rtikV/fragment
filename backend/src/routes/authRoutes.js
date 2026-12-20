import { createHash } from 'node:crypto';
import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createAuthController } from '../controllers/authController.js';
import { createAuthentication } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';
import { errorBody } from '../utils/apiError.js';
import { loginSchema, signupSchema } from '../validators/auth.js';

function authLimiter(windowMs, limit, skipSuccessfulRequests = false, keyGenerator) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests,
    requestWasSuccessful: (_request, response) =>
      response.statusCode < 400 || response.statusCode >= 500,
    ...(keyGenerator ? { keyGenerator } : {}),
    handler: (_request, response) =>
      response
        .status(429)
        .json(errorBody('RATE_LIMITED', 'Too many attempts. Please try again later.')),
  });
}

export function createAuthRouter({ config, users }) {
  const router = Router();
  const controller = createAuthController({ config, users });
  const auth = createAuthentication({ config, users });

  router.use((_request, response, next) => {
    response.set('Cache-Control', 'no-store');
    next();
  });

  router.post(
    '/signup',
    authLimiter(60 * 60 * 1000, 8),
    validateBody(signupSchema),
    controller.signup,
  );
  router.post(
    '/login',
    authLimiter(15 * 60 * 1000, 60),
    authLimiter(15 * 60 * 1000, 15, true),
    validateBody(loginSchema),
    authLimiter(15 * 60 * 1000, 10, true, (request) =>
      createHash('sha256').update(request.validatedBody.email).digest('hex'),
    ),
    controller.login,
  );
  router.get('/me', auth.required, controller.me);
  router.post('/logout', auth.optional, controller.logout);
  return router;
}
