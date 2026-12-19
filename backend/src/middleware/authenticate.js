import { ApiError } from '../utils/apiError.js';
import { readSession, sessionCookie } from '../utils/session.js';

export function createAuthentication({ config, users }) {
  const cookie = sessionCookie(config);

  async function resolveSession(request, response) {
    const rawToken = request.cookies[cookie.name];
    const session = readSession(rawToken, config.jwtSecret);
    if (!session) {
      if (rawToken) response.clearCookie(cookie.name, cookie.options);
      return null;
    }

    const user = await users.findSessionUser(session.userId, session.tokenHash, new Date());
    if (!user) {
      response.clearCookie(cookie.name, cookie.options);
      return null;
    }

    return { user, session };
  }

  async function optional(request, response, next) {
    request.auth = await resolveSession(request, response);
    next();
  }

  async function required(request, response, next) {
    request.auth = await resolveSession(request, response);
    if (!request.auth) {
      return next(new ApiError(401, 'AUTH_REQUIRED', 'Please sign in to continue.'));
    }
    next();
  }

  return { optional, required };
}
