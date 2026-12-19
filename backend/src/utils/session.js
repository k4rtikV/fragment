import { createHash, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';

const issuer = 'fragment-api';
const audience = 'fragment-web';
const lifetimeSeconds = 7 * 24 * 60 * 60;

function hashTokenId(tokenId) {
  return createHash('sha256').update(tokenId).digest('hex');
}

export function issueSession(userId, secret) {
  const tokenId = randomUUID();
  const now = Math.floor(Date.now() / 1000);
  const token = jwt.sign({ iat: now }, secret, {
    algorithm: 'HS256',
    issuer,
    audience,
    subject: String(userId),
    jwtid: tokenId,
    expiresIn: lifetimeSeconds,
  });

  return {
    token,
    session: {
      tokenHash: hashTokenId(tokenId),
      createdAt: new Date(now * 1000),
      expiresAt: new Date((now + lifetimeSeconds) * 1000),
    },
  };
}

export function readSession(token, secret) {
  if (typeof token !== 'string' || !token) return null;

  try {
    const claims = jwt.verify(token, secret, {
      algorithms: ['HS256'],
      issuer,
      audience,
    });

    if (
      typeof claims !== 'object' ||
      typeof claims.sub !== 'string' ||
      !/^[a-f0-9]{24}$/i.test(claims.sub) ||
      typeof claims.jti !== 'string' ||
      typeof claims.exp !== 'number'
    ) {
      return null;
    }

    return { userId: claims.sub, tokenHash: hashTokenId(claims.jti) };
  } catch (error) {
    if (error instanceof jwt.JsonWebTokenError) return null;
    throw error;
  }
}

export function sessionCookie(config) {
  return {
    name: config.isProduction ? '__Host-fragment_session' : 'fragment_session',
    options: {
      httpOnly: true,
      secure: config.isProduction,
      sameSite: 'lax',
      path: '/',
    },
    maxAge: lifetimeSeconds * 1000,
  };
}
