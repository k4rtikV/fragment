// Bound embedded arrays to keep the two-collection design safely below MongoDB's document limit.
export const maxLikesPerPost = 5000;
export const maxCommentsPerPost = 1000;
export const maxCommentLength = 500;
