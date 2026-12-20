# Fragment

Pieces of everyday life.

A mini social sharing application built for the 3W full-stack internship assignment.

## Development status

Fragment includes account creation, sign-in and revocable cookie sessions, a public feed, text and image posts, dedicated shareable post links, owner-only editing and deletion, likes, public cursor-paginated comments, owner-only comment deletion, public liker identities, public profiles, feed sorting, private bookmarks, notifications and consistent guest sign-in prompts.

## Prerequisites

- Node.js 24 or newer
- npm
- Git
- MongoDB Atlas cluster and a database user with access to the `fragment` database

## Local setup

From the repository root:

```sh
npm ci
```

Copy `backend/.env.example` to `backend/.env`. Set `MONGODB_URI` to the Atlas connection string and generate a random JWT secret:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Paste the generated value into `JWT_SECRET` inside the local environment file. Keep all credentials private. Allow the development machine's IP address in the Atlas network access list.

```sh
npm run dev
```

The frontend runs at http://localhost:5173 and forwards `/api` to Express at http://localhost:5000. The API connects to MongoDB and ensures the users and posts collection indexes exist before it starts listening.

### Image storage

Set the three Cloudinary variables in the existing local backend environment file: `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, and `CLOUDINARY_API_SECRET`. Keep them server-side. All three may be blank for text-only development. JPEG, PNG and WebP images up to 3 MiB are accepted, verified by signature and uploaded as resized WebP images. The database stores metadata, not binary images. Image removal is best-effort; failed Cloudinary cleanup is logged with an asset identifier for operational follow-up.

### Image viewing

Published images can be enlarged in a keyboard-accessible lightbox by guests or signed-in users. The viewer opens on demand and uses the existing image delivery URL, preserving the stored image aspect ratio. It creates no uploads, additional transformations or duplicate assets. Feed images remain lazy-loaded. Browser/CDN caching can reduce repeat delivery, but Cloudinary bandwidth still depends on actual traffic and account-wide usage.

### Public profiles

Profile pages at `/users/:username` display initial-based avatars, public identity, joining date, published post count and likes received. Any visitor may view a user's cursor-paginated posts. Public API responses exclude email, password hashes and sessions. The backend uses an author-specific compound index and derives statistics from existing posts, not duplicate counters. Usernames and display names remain unchanged; no private profile settings are included.

### Feed sorting

The public feed supports Latest, Most liked and Most discussed. Rankings are queried on the server from current embedded engagement totals. Equal counts are ordered by newest timestamp and then descending post ID. All modes use cursor pagination; a feed cursor belongs to its selected mode. Profile and comment lists stay chronological. Ranked queries have a five-second database time limit, disk spilling disabled, and the existing read rate limit. No additional collection or data migration is required. Live rankings can change between page requests; the UI suppresses duplicate post IDs and provides Refresh rankings to restart from the current first page. This is live pagination, not an immutable ranking snapshot.

### Private bookmarks

Signed-in users may save or remove public posts for later reading. Only the authenticated account can access its bookmark list, through its own profile's Bookmarked posts tab or the private `/api/users/me/bookmarks` endpoint. The list is paginated by original post creation time (newest posts first). Public profiles and account responses do not reveal bookmark lists or totals; post responses contain only the current viewer's bookmark flag. A bounded array of up to 500 unique post references lives in the existing users collection. No post content or images are copied. Deleting a post removes its references; any stale reference after an interrupted cleanup is excluded from reads and reclaimed when necessary. Saving or removing a bookmark is idempotent, authenticated, origin-checked and rate-limited. No new Cloudinary assets or transformations are created.

### Notifications

Signed-in users see the latest 100 active notifications for likes and comments on their own posts. Only engagement created after this feature is installed is eligible; existing likes and comments are not backfilled. Notifications are derived from the existing post records, including persistent read flags on individual engagement events and a private mark-all-read timestamp on the recipient's user record. This keeps notification creation and removal atomic with likes/comments and requires no new collection, duplicated events, media assets, email, push service or WebSockets. Unlike, comment deletion and post deletion automatically remove their corresponding notifications. Self-engagement is excluded. The count is for the latest 100 active notifications, not a lifetime total. The owner's indexed post query is scoped, time-limited to five seconds, and bounded to 100 results; it scans the owner's engagement records on demand, a trade-off for a small assignment app. The client polls only while signed in and visible, at 30-second intervals, and refreshes on focus or when the notification panel opens. Opening a notification marks it read and navigates to its post (comments section for comment notifications). The read-all action marks activity through the server's current time, including older items outside the visible list.

### Guest access

Guests can browse and sort the feed, visit public profiles and post details, read comments, enlarge images, share post links and switch themes. Like, bookmark and comment actions open a keyboard-accessible sign-in prompt without making a write request. The prompt can be dismissed to continue browsing. Existing authentication and authorization middleware remain the server-side security boundary.

Sign-in and account creation preserve a validated internal return destination, including supported feed sorts, public profiles and post/comment links. This destination is carried in router history state, validated against existing app routes, and defaults to the feed if missing or invalid. After successful sign-in, guests return to the browsing destination and must explicitly repeat any intended write. No action is automatically replayed. The original scroll position or accumulated feed pagination is not guaranteed across authentication.

### Public liker identities

The heart toggles a like for signed-in users; guests see the sign-in prompt. The adjacent like count opens a keyboard-accessible, cursor-paginated list of public liker usernames and names for any visitor. The read endpoint is `GET /api/posts/:id/likes`, with a default page size of 20, a maximum of 30 and a stable user-ID cursor. It uses the existing embedded records, including legacy likes with no notification timestamp. It exposes only public identity fields, not notification metadata, email addresses or account sessions. The list loads only when requested and does not increase feed payloads or introduce another collection. Like/unlike updates reconcile the current viewer's feed, profile, bookmark and detail caches, then refresh server-side rankings.

### Interface and accessibility

The Timeless Blue light and dark themes use shared control sizing, focus styles, and hover/pressed feedback. The feed, authentication forms, profiles, comments and modal panels adapt to narrow mobile and short landscape viewports. The heart and adjacent liker-list count remain separate controls; on the smallest screens the share action uses an icon with an accessible name instead of its text label. The header keeps the profile avatar accessible when the username is hidden for space.

Navigation includes a keyboard skip link and moves focus to the main content when the route changes. Post action menus close on outside clicks or Escape, and inline editing/deletion confirmations restore focus when canceled. Modal headings and close controls remain reachable during long-list scrolling. Route-entry, modal and control animations are short and respect the operating system's reduced-motion preference. Theme changes apply before the next paint. The feed composer starts expanded and can be collapsed to a compact header using its chevron. Hidden composer controls are inert. The current account’s unpublished text and selected image are saved locally in the browser’s IndexedDB, not uploaded or stored in MongoDB or Cloudinary before publication. Drafts are restored on reload, feed return, and subsequent sign-in on the same browser and origin. Successful publication or confirmed discard removes the draft; removing the attachment updates it. The composer reflects local save status and warns about failed storage. Drafts are not synced across browsers or devices, are not encrypted at rest by the application, and clearing browser data removes them. No edit-post drafts are persisted. A subtle gold star, “Your post” label and matching card outline identify posts owned by the current viewer without affecting feed ordering or permissions. Initial-based avatars use a lowercase initial with a dot, consistent with the Fragment wordmark. The P5 pass changes presentation and interaction only; it adds no API routes, collections, packages, or new social features.

### Engagement limits

Each post supports up to 5,000 unique likes and 1,000 embedded comments. Comment text is limited to 500 characters; comment pages contain 20 items by default. Like and comment writes require authentication and are rate-limited independently of post creation/editing. The embedded caps prevent unbounded document growth while retaining exactly two collections. Engagement updates do not change the post's edit version or timestamp.

## Checks

```sh
npm run check
npm audit
```

The default suite runs independently of a remote database using injected repositories and a simulated media provider. The optional MongoDB adapter integration tests requires a dedicated disposable MongoDB server connection via `TEST_MONGODB_URI`. Each creates and removes a uniquely named test database; the test database user must have that permission. Do not provide production database credentials for this test.

## Architecture

The root uses npm workspaces to manage separate frontend and backend applications. Authentication uses a signed, HttpOnly cookie and bounded session records embedded inside the users collection. The only other collection is posts, with embedded author, image metadata, likes and comments. The planned production services are Vercel, Render, MongoDB Atlas and Cloudinary. Production API rewrites and the exact frontend origin will be configured during deployment.
