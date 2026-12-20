import { ApiError } from '../utils/apiError.js';
import { maxBookmarksPerUser } from '../utils/bookmarkLimits.js';
import { decodeCursor, encodeCursor, requirePostId } from '../utils/postCursor.js';
import { postView } from '../utils/postView.js';
import { pageQuerySchema } from '../validators/posts.js';

function notFound() {
  return new ApiError(404, 'POST_NOT_FOUND', 'Post not found.');
}

export function createBookmarkController({ users, posts }) {
  return {
    async list(request, response) {
      const parsed = pageQuerySchema.safeParse(request.query);
      if (!parsed.success)
        throw new ApiError(400, 'INVALID_FEED_QUERY', 'Invalid feed parameters.');
      const { cursor, limit } = parsed.data;
      const user = request.auth.user;
      const ids = user.bookmarks ?? [];
      const rows = await posts.list({
        ids,
        cursor: decodeCursor(cursor),
        limit: limit + 1,
        viewerId: user._id,
      });
      const page = rows.slice(0, limit);
      response.set('Cache-Control', 'no-store');
      response.json({
        posts: page.map((post) => postView(post, user._id, ids)),
        nextCursor: rows.length > limit ? encodeCursor(page.at(-1)) : null,
      });
    },

    async add(request, response) {
      const id = requirePostId(request.params.id);
      const user = request.auth.user;
      if (!(await posts.exists(id))) throw notFound();
      let added = await users.addBookmark(user._id, id);
      if (!added) {
        // Recover capacity if an earlier deleted-post cleanup did not complete.
        const refs = (user.bookmarks ?? []).map(String);
        if (refs.length) {
          const live = new Set(await posts.existingIds(refs));
          await users.removeMissingBookmarks(
            user._id,
            refs.filter((ref) => !live.has(ref)),
          );
          added = await users.addBookmark(user._id, id);
        }
      }
      // Close the save-vs-delete race; missing posts can never appear in the list.
      if (!(await posts.exists(id))) {
        await users.removeBookmark(user._id, id);
        throw notFound();
      }
      if (!added) {
        throw new ApiError(
          409,
          'BOOKMARK_LIMIT',
          `Save up to ${maxBookmarksPerUser} posts. Remove a bookmark to save another.`,
        );
      }
      response.set('Cache-Control', 'no-store');
      response.json({ bookmarkedByMe: true });
    },

    async remove(request, response) {
      const id = requirePostId(request.params.id);
      await users.removeBookmark(request.auth.user._id, id);
      response.set('Cache-Control', 'no-store');
      response.json({ bookmarkedByMe: false });
    },
  };
}
