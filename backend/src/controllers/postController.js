import { databaseUnavailable } from '../utils/databaseErrors.js';
import { ApiError } from '../utils/apiError.js';
import { decodeCursor, encodeCursor, requirePostId } from '../utils/postCursor.js';
import { postView } from '../utils/postView.js';
import { feedQuerySchema } from '../validators/posts.js';

function requireContent(text, image) {
  if (!text && !image) {
    throw new ApiError(400, 'EMPTY_POST', 'Add text or an image before publishing.');
  }
}

function notFound() {
  return new ApiError(404, 'POST_NOT_FOUND', 'Post not found.');
}

async function cleanImage(media, image) {
  if (!image) return;

  // The post change is authoritative. A provider failure can require operational cleanup.
  try {
    if (await media.removeImage(image.publicId)) return;
  } catch {
    // Report the asset ID without provider credentials or raw errors.
  }
  console.warn('Media cleanup may be required for:', image.publicId);
}

export function createPostController({ posts, media, users }) {
  return {
    async list(request, response) {
      const parsed = feedQuerySchema.safeParse(request.query);
      if (!parsed.success)
        throw new ApiError(400, 'INVALID_FEED_QUERY', 'Invalid feed parameters.');
      const { limit, cursor, sort } = parsed.data;

      const viewerId = request.auth?.user._id;
      const rows = await posts.list({
        limit: limit + 1,
        cursor: decodeCursor(cursor, sort),
        viewerId,
        sort,
      });
      const page = rows.slice(0, limit);
      const nextCursor = rows.length > limit ? encodeCursor(page.at(-1), sort) : null;

      response.set('Cache-Control', 'no-store');
      response.json({
        posts: page.map((post) => postView(post, viewerId, request.auth?.user.bookmarks)),
        nextCursor,
      });
    },

    async get(request, response) {
      const viewerId = request.auth?.user._id;
      const post = await posts.findView(requirePostId(request.params.id), viewerId);
      if (!post) throw notFound();

      response.set('Cache-Control', 'no-store');
      response.json({ post: postView(post, viewerId, request.auth?.user.bookmarks) });
    },

    async create(request, response) {
      const { text } = request.validatedBody;
      const file = request.validatedImage;
      requireContent(text, file);

      const user = request.auth.user;
      const image = file ? await media.uploadImage(file) : null;
      let post;

      try {
        post = await posts.create({
          author: { userId: user._id, username: user.username, displayName: user.displayName },
          text,
          image,
        });
      } catch (error) {
        if (image && databaseUnavailable(error)) {
          console.warn('Media reconciliation may be required for:', image.publicId);
        } else await cleanImage(media, image);
        throw error;
      }

      response.status(201).json({ post: postView(post, user._id) });
    },

    async edit(request, response) {
      const id = requirePostId(request.params.id);
      const userId = request.auth.user._id;
      const { text, imageAction, version } = request.validatedBody;
      const file = request.validatedImage;

      if ((imageAction === 'replace') !== Boolean(file)) {
        throw new ApiError(
          400,
          'INVALID_IMAGE_ACTION',
          'Choose an image when replacing an attachment.',
        );
      }

      const previous = await posts.findOwned(id, userId);
      if (!previous) throw notFound();

      if (previous.contentVersion !== version) {
        throw new ApiError(409, 'POST_CHANGED', 'This post has changed. Refresh and try again.');
      }

      requireContent(
        text,
        imageAction === 'replace' ? file : imageAction === 'keep' ? previous.image : null,
      );
      const replacement = file ? await media.uploadImage(file) : null;
      const image = imageAction === 'keep' ? previous.image : replacement;
      let updated;

      try {
        updated = await posts.updateOwned({ id, userId, version, text, image });
      } catch (error) {
        if (replacement && databaseUnavailable(error)) {
          console.warn('Media reconciliation may be required for:', replacement.publicId);
        } else await cleanImage(media, replacement);
        throw error;
      }

      if (!updated) {
        await cleanImage(media, replacement);
        throw new ApiError(409, 'POST_CHANGED', 'This post has changed. Refresh and try again.');
      }

      if (imageAction !== 'keep') await cleanImage(media, previous.image);
      const post = await posts.findView(id, userId);
      if (!post) throw notFound();

      response.json({ post: postView(post, userId, request.auth.user.bookmarks) });
    },

    async remove(request, response) {
      const removed = await posts.deleteOwned(
        requirePostId(request.params.id),
        request.auth.user._id,
      );
      if (!removed) throw notFound();

      // Deletion remains authoritative even if reference cleanup fails.
      try {
        await users.removePostBookmarks(removed._id);
      } catch {
        console.warn('Bookmark cleanup may be required for:', String(removed._id));
      }
      await cleanImage(media, removed.image);
      response.status(204).end();
    },
  };
}
