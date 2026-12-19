import { ApiError } from '../utils/apiError.js';
import { dummyPasswordHash, hashPassword, verifyPassword } from '../utils/password.js';
import { issueSession, sessionCookie } from '../utils/session.js';

function accountView(user) {
  return {
    id: String(user._id),
    displayName: user.displayName,
    username: user.username,
    email: user.email,
    createdAt: user.createdAt,
  };
}

export function createAuthController({ config, users }) {
  const cookie = sessionCookie(config);

  return {
    async signup(request, response) {
      const { displayName, username, email, password } = request.validatedBody;
      const passwordHash = await hashPassword(password);

      try {
        await users.createUser({ displayName, username, email, passwordHash });
      } catch (error) {
        if (error?.code === 11000) {
          throw new ApiError(409, 'ACCOUNT_EXISTS', 'This email or username is already in use.');
        }
        throw error;
      }

      response.status(201).json({ message: 'Account created. Sign in to continue.' });
    },

    async login(request, response) {
      const { email, password } = request.validatedBody;
      const user = await users.findByEmailForLogin(email);
      const valid = await verifyPassword(password, user?.passwordHash ?? dummyPasswordHash);

      if (!user || !valid) {
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
      }

      const { token, session } = issueSession(user._id, config.jwtSecret);
      if (!(await users.addSession(user._id, session))) {
        throw new ApiError(401, 'INVALID_CREDENTIALS', 'Incorrect email or password.');
      }

      response.cookie(cookie.name, token, { ...cookie.options, maxAge: cookie.maxAge });
      response.json({ user: accountView(user) });
    },

    me(request, response) {
      response.json({ user: accountView(request.auth.user) });
    },

    async logout(request, response) {
      if (request.auth) {
        const { userId, tokenHash } = request.auth.session;
        await users.removeSession(userId, tokenHash);
      }

      response.clearCookie(cookie.name, cookie.options);
      response.status(204).end();
    },
  };
}
