import { maxLikesPerPost, maxCommentsPerPost } from './engagementLimits.js';

export const feedSortModes = ['latest', 'liked', 'discussed'];

export function feedRankField(sort) {
  if (sort === 'liked') return 'likesCount';
  if (sort === 'discussed') return 'commentsCount';
  return null;
}

export function feedRank(post, sort) {
  if (sort === 'liked') return post.likesCount ?? post.likes?.length ?? 0;
  if (sort === 'discussed') return post.commentsCount ?? post.comments?.length ?? 0;
  return 0;
}

export function isValidRank(score, sort) {
  return (
    Number.isSafeInteger(score) &&
    score >= 0 &&
    score <= (sort === 'liked' ? maxLikesPerPost : maxCommentsPerPost)
  );
}
