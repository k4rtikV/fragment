# Fragment

Pieces of everyday life.

A mini social sharing application built for the 3W full-stack internship assignment.

## Development status

P4 implements likes, unlikes and public cursor-paginated comments, with owner-only comment deletion, in addition to the public feed, text and image posts, dedicated post links, and owner-only post editing and deletion. Account creation, sign-in and revocable cookie sessions are implemented.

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
