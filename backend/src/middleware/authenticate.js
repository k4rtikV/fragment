import { ApiError } from '../utils/apiError.js';
import { readSession, sessionCookie } from '../utils/session.js';

export function createAuthentication({ config, users }) {
  const cookie = sessionCookie(config);

  async function resolveSession(request) {
    const rawToken = request.cookies[cookie.name];
    const session = readSession(rawToken, config.jwtSecret);
    // A late invalid-session response must not clear a newer login cookie.
    if (!session) return null;

    const user = await users.findSessionUser(session.userId, session.tokenHash, new Date());
    if (!user) return null;

    return { user, session };
  }

  function checkViewer(request) {
    const expected = request.get('X-Fragment-Viewer');
    const actual = request.auth ? String(request.auth.user._id) : 'guest';
    if (expected !== undefined && expected !== actual) {
      throw new ApiError(
        409,
        'SESSION_CHANGED',
        'Your session changed. Review the page before trying again.',
      );
    }
  }

  async function optional(request, _response, next) {
    request.auth = await resolveSession(request);
    checkViewer(request);
    next();
  }

  async function required(request, _response, next) {
    request.auth = await resolveSession(request);
    checkViewer(request);
    if (!request.auth) {
      return next(new ApiError(401, 'AUTH_REQUIRED', 'Please sign in to continue.'));
    }
    next();
  }

  return { optional, required };
}
