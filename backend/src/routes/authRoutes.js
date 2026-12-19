import { Router } from 'express';
import { rateLimit } from 'express-rate-limit';
import { createAuthController } from '../controllers/authController.js';
import { createAuthentication } from '../middleware/authenticate.js';
import { validateBody } from '../middleware/validate.js';
import { errorBody } from '../utils/apiError.js';
import { loginSchema, signupSchema } from '../validators/auth.js';

function authLimiter(windowMs, limit, skipSuccessfulRequests = false) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-8',
    legacyHeaders: false,
    skipSuccessfulRequests,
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
    authLimiter(15 * 60 * 1000, 15, true),
    validateBody(loginSchema),
    controller.login,
  );
  router.get('/me', auth.required, controller.me);
  router.post('/logout', auth.optional, controller.logout);
  return router;
}
