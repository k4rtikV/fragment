import { randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import { promisify } from 'node:util';
import { createAdmission } from './admission.js';

const deriveKey = promisify(scrypt);
const admitPassword = createAdmission(
  2,
  'AUTH_BUSY',
  'Sign-in and signup are busy. Try again shortly.',
);
const keyLength = 64;
// A memory-hard configuration with a practical memory footprint on free-tier hosting.
const options = { N: 2 ** 15, r: 8, p: 3, maxmem: 64 * 1024 * 1024 };
const prefix = 'scrypt-v1';

export const dummyPasswordHash = `${prefix}:${Buffer.alloc(16).toString('base64url')}:${Buffer.alloc(keyLength).toString('base64url')}`;

export async function hashPassword(password) {
  const salt = randomBytes(16);
  const key = await admitPassword(() => deriveKey(password, salt, keyLength, options));
  return `${prefix}:${salt.toString('base64url')}:${key.toString('base64url')}`;
}

export async function verifyPassword(password, storedHash) {
  const parts = typeof storedHash === 'string' ? storedHash.split(':') : [];
  if (parts.length !== 3 || parts[0] !== prefix) return false;

  const salt = Buffer.from(parts[1], 'base64url');
  const expected = Buffer.from(parts[2], 'base64url');

  if (salt.length !== 16 || expected.length !== keyLength) return false;

  const actual = await admitPassword(() => deriveKey(password, salt, keyLength, options));
  return timingSafeEqual(expected, actual);
}
