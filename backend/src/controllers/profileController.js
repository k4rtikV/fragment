import { ApiError } from '../utils/apiError.js';
import { decodeCursor, encodeCursor } from '../utils/postCursor.js';
import { postView } from '../utils/postView.js';
import { pageQuerySchema } from '../validators/posts.js';

export function createProfileController({ users, posts }) {
  async function findProfile(username) {
    if (typeof username !== 'string' || !/^[a-z0-9_]{3,24}$/i.test(username)) {
      throw new ApiError(400, 'INVALID_USERNAME', 'Invalid username.');
    }
    const profile = await users.findPublicByUsername(username.toLowerCase());
    if (!profile) throw new ApiError(404, 'PROFILE_NOT_FOUND', 'Profile not found.');
    return profile;
  }

  return {
    async get(request, response) {
      const user = await findProfile(request.params.username);
      const stats = await posts.authorStats(user._id);
      response.set('Cache-Control', 'no-store');
      // Explicit public allowlist; never serialize an account or session document.
      response.json({
        profile: {
          id: String(user._id),
          displayName: user.displayName,
          username: user.username,
          createdAt: user.createdAt,
          postsCount: stats.postsCount,
          likesReceived: stats.likesReceived,
        },
      });
    },

    async listPosts(request, response) {
      const parsed = pageQuerySchema.safeParse(request.query);
      if (!parsed.success) {
        throw new ApiError(400, 'INVALID_FEED_QUERY', 'Invalid feed parameters.');
      }
      const user = await findProfile(request.params.username);
      const { limit, cursor } = parsed.data;
      const viewerId = request.auth?.user._id;
      const rows = await posts.list({
        authorId: user._id,
        limit: limit + 1,
        cursor: decodeCursor(cursor),
        viewerId,
      });
      const page = rows.slice(0, limit);
      response.set('Cache-Control', 'no-store');
      response.json({
        posts: page.map((post) => postView(post, viewerId, request.auth?.user.bookmarks)),
        nextCursor: rows.length > limit ? encodeCursor(page.at(-1)) : null,
      });
    },
  };
}
