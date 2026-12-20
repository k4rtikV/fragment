import { Types } from 'mongoose';
import { ApiError } from './apiError.js';
import { feedRank, feedRankField, feedSortModes, isValidRank } from './feedSort.js';

const idPattern = /^[a-f0-9]{24}$/i;

export function requirePostId(id) {
  if (typeof id !== 'string' || !idPattern.test(id)) {
    throw new ApiError(400, 'INVALID_POST_ID', 'Invalid post ID.');
  }
  return id;
}

// Mode is present only for main-feed cursors. Profile and comment cursors remain chronological.
export function encodeCursor(post, sort) {
  return Buffer.from(
    JSON.stringify({
      createdAt: new Date(post.createdAt).toISOString(),
      id: String(post._id),
      ...(sort && { sort }),
      ...(feedRankField(sort) && { score: feedRank(post, sort) }),
    }),
  ).toString('base64url');
}

export function decodeCursor(value, sort) {
  if (!value) return null;

  try {
    if (!/^[A-Za-z0-9_-]+$/.test(value) || value.length > 160) throw new Error();
    const cursor = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
    const ranked = Boolean(feedRankField(sort));
    if (
      !cursor ||
      typeof cursor.createdAt !== 'string' ||
      typeof cursor.id !== 'string' ||
      !idPattern.test(cursor.id) ||
      cursor.sort !== sort ||
      (sort && !feedSortModes.includes(sort)) ||
      Object.keys(cursor).length !== 2 + Number(Boolean(sort)) + Number(ranked) ||
      (ranked && !isValidRank(cursor.score, sort))
    )
      throw new Error();
    const createdAt = new Date(cursor.createdAt);
    if (createdAt.toISOString() !== cursor.createdAt) throw new Error();
    return { createdAt, id: new Types.ObjectId(cursor.id), ...(ranked && { score: cursor.score }) };
  } catch {
    throw new ApiError(400, 'INVALID_CURSOR', 'Invalid pagination cursor.');
  }
}
