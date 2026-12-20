import { Types } from 'mongoose';
import { ApiError } from './apiError.js';

const idPattern = /^[a-f0-9]{24}$/i;

export function requirePostId(id) {
  if (typeof id !== 'string' || !idPattern.test(id)) {
    throw new ApiError(400, 'INVALID_POST_ID', 'Invalid post ID.');
  }
  return id;
}

export function encodeCursor(post) {
  return Buffer.from(
    JSON.stringify({ createdAt: new Date(post.createdAt).toISOString(), id: String(post._id) }),
  ).toString('base64url');
}

export function decodeCursor(value) {
  if (!value) return null;

  try {
    if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length > 160) throw new Error();
    const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    if (
      typeof cursor.createdAt !== 'string' ||
      typeof cursor.id !== 'string' ||
      !idPattern.test(cursor.id)
    )
      throw new Error();
    const createdAt = new Date(cursor.createdAt);
    if (createdAt.toISOString() !== cursor.createdAt) throw new Error();
    return { createdAt, id: new Types.ObjectId(cursor.id) };
  } catch {
    throw new ApiError(400, 'INVALID_CURSOR', 'Invalid pagination cursor.');
  }
}
