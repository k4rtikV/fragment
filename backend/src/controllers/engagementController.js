import { Types } from 'mongoose';
import { ApiError } from '../utils/apiError.js';
import { commentView } from '../utils/commentView.js';
import { maxLikesPerPost, maxCommentsPerPost } from '../utils/engagementLimits.js';
import { decodeCursor, encodeCursor, requirePostId } from '../utils/postCursor.js';
import { commentsQuerySchema, likesQuerySchema } from '../validators/engagement.js';

function notFound() {
  return new ApiError(404, 'POST_NOT_FOUND', 'Post not found.');
}

function requireCommentId(id) {
  if (typeof id !== 'string' || !/^[a-f0-9]{24}$/i.test(id)) {
    throw new ApiError(400, 'INVALID_COMMENT_ID', 'Invalid comment ID.');
  }
  return id;
}

export function createEngagementController({ posts }) {
  async function setLike(request, response, liked) {
    const id = requirePostId(request.params.id);
    const user = request.auth.user;
    const result = await posts.setLike({ id, user, liked });
    if (!result) throw notFound();
    if (liked && !result.likedByMe && result.likesCount >= maxLikesPerPost) {
      throw new ApiError(409, 'LIKE_LIMIT', 'This post has reached its like limit.');
    }
    response.set('Cache-Control', 'no-store');
    response.json({ likedByMe: result.likedByMe, likesCount: result.likesCount });
  }

  return {
    like(request, response) {
      return setLike(request, response, true);
    },

    unlike(request, response) {
      return setLike(request, response, false);
    },

    async listLikes(request, response) {
      const id = requirePostId(request.params.id);
      const parsed = likesQuerySchema.safeParse(request.query);
      if (!parsed.success)
        throw new ApiError(400, 'INVALID_LIKES_QUERY', 'Invalid like pagination parameters.');
      const { cursor, limit } = parsed.data;
      const rows = await posts.listLikes({
        id,
        cursor: cursor ? new Types.ObjectId(cursor) : null,
        limit: limit + 1,
      });
      if (!rows) throw notFound();
      const page = rows.slice(0, limit);
      const nextCursor = rows.length > limit ? String(page.at(-1).userId) : null;
      response.set('Cache-Control', 'no-store');
      response.json({
        likes: page.map((like) => ({
          id: String(like.userId),
          username: like.username,
          displayName: like.displayName || like.username,
        })),
        nextCursor,
      });
    },

    async listComments(request, response) {
      const id = requirePostId(request.params.id);
      const parsed = commentsQuerySchema.safeParse(request.query);
      if (!parsed.success)
        throw new ApiError(400, 'INVALID_COMMENTS_QUERY', 'Invalid comment pagination parameters.');
      const { cursor, limit } = parsed.data;
      const rows = await posts.listComments({ id, cursor: decodeCursor(cursor), limit: limit + 1 });
      if (!rows) throw notFound();
      const page = rows.slice(0, limit);
      const nextCursor = rows.length > limit ? encodeCursor(page.at(-1)) : null;
      response.set('Cache-Control', 'no-store');
      response.json({ comments: page.map(commentView), nextCursor });
    },

    async createComment(request, response) {
      const id = requirePostId(request.params.id);
      const user = request.auth.user;
      const comment = {
        _id: new Types.ObjectId(),
        userId: user._id,
        username: user.username,
        displayName: user.displayName,
        text: request.validatedBody.text,
        createdAt: new Date(),
        notificationEnabled: true,
      };
      const result = await posts.addComment({ id, comment });
      if (!result) throw notFound();
      if (!result.added) {
        throw new ApiError(
          409,
          'COMMENT_LIMIT',
          `This post has reached its ${maxCommentsPerPost}-comment limit.`,
        );
      }
      response.set('Cache-Control', 'no-store');
      response.status(201).json({ comment: commentView(comment) });
    },

    async deleteComment(request, response) {
      const id = requirePostId(request.params.id);
      const commentId = requireCommentId(request.params.commentId);
      const removed = await posts.deleteComment({ id, commentId, userId: request.auth.user._id });
      if (!removed) throw new ApiError(404, 'COMMENT_NOT_FOUND', 'Comment not found.');
      response.status(204).end();
    },
  };
}
