# Fragment

_Pieces of everyday life._

A full-stack social sharing application built with the MERN stack.

**3W Full Stack Internship Assignment — Mini Social Post Application**

[**Live demo**](https://fragment-one-omega.vercel.app) · [Source code](https://github.com/k4rtikV/fragment) · [API readiness](https://fragment-one-omega.vercel.app/api/ready)

---

## About

Fragment is a responsive social feed for sharing text, images and everyday moments. Visitors can browse without an account; signed-in users can publish posts, interact with others, save posts and receive notifications.

The application implements the assignment's core social posting requirements while extending them with a polished, accessible interface, persistent drafts, private bookmarks and production-oriented validation and error handling.

The interface uses an original Timeless Blue visual identity with light and dark themes, inspired by familiar social posting workflows.

## Live deployment

| Service                  | Link                                                                   |
| ------------------------ | ---------------------------------------------------------------------- |
| Web application (Vercel) | [fragment-one-omega.vercel.app](https://fragment-one-omega.vercel.app) |
| Backend API (Render)     | [API health](https://fragment-api-0ipk.onrender.com/api/health)        |
| Database readiness       | [API readiness](https://fragment-one-omega.vercel.app/api/ready)       |
| Source repository        | [k4rtikV/fragment](https://github.com/k4rtikV/fragment)                |

> **Reviewer note:** The backend runs on Render's free tier. After inactivity, the first request may take around a minute or longer while the service starts. Please allow the feed to finish loading before retrying. Existing demo and test posts are intentionally retained so that the feed, images and engagement can be explored immediately.

### Try the application

1. Open the live demo and browse the public feed.
2. Create an account or sign in to access the post composer.
3. Publish a text post, an image post or a post containing both.
4. Explore likes, comments, public profiles, bookmarks and notifications.
5. Open a shared post link, switch themes, or try the application on a mobile device.
6. Start a draft and refresh the page in the same browser to see local draft restoration.

No reviewer credentials are required for guest browsing. Please use a dedicated password if creating a demo account.

## Features

| Area            | Capabilities                                                                                                    |
| --------------- | --------------------------------------------------------------------------------------------------------------- |
| Authentication  | Email/password signup and sign-in, persistent cookie-based sessions and sign-out                                |
| Posts           | Text, image or combined posts; edit and delete your own posts; dedicated shareable post URLs                    |
| Feed            | Public guest access, cursor-based pagination, Latest, Most liked and Most discussed sorting                     |
| Engagement      | Like/unlike, public liker list, paginated comments, delete your own comments                                    |
| Profiles        | Public profiles, post history, post count and likes received                                                    |
| Bookmarks       | Save posts privately and revisit them from your profile                                                         |
| Notifications   | Likes and comments on your posts, unread indicators, individual and bulk read actions                           |
| Drafts          | Account-scoped local text and image drafts, collapse/expand, restore and discard                                |
| Media           | Image preview, replacement, removal, optimized uploads and a full-size image viewer                             |
| User experience | Responsive layouts, light/dark themes, loading and error states, accessible controls and reduced-motion support |

Guests can read posts and comments, browse profiles, view images, sort the feed and share URLs. Actions that require an account display a sign-in prompt; they are never automatically replayed after authentication.

## Technology stack

| Layer                        | Technologies                                                                        |
| ---------------------------- | ----------------------------------------------------------------------------------- |
| Frontend                     | React, Vite, JavaScript, CSS Modules, React Router                                  |
| Client data and forms        | TanStack Query, Axios, React Hook Form, Zod                                         |
| Backend                      | Node.js, Express, REST API                                                          |
| Database                     | MongoDB Atlas, Mongoose                                                             |
| Authentication               | Cookie-based JWT authentication with revocable server-side sessions, Node.js scrypt |
| Image processing and storage | Sharp, Cloudinary                                                                   |
| Quality and tooling          | npm workspaces, ESLint, Prettier, Node.js test runner, Supertest                    |
| Deployment                   | Vercel (frontend), Render (backend)                                                 |

## Architecture

```mermaid
flowchart LR
    Browser["Browser"] --> Vercel["Vercel · React / Vite"]
    Vercel -->|"/api/*"| API["Render · Express API"]
    API <--> DB["MongoDB Atlas"]
    API -->|Validated image upload| Media["Cloudinary"]
    Media -->|Image delivery| Browser
```

The frontend and backend are separate npm workspaces in a single repository, with shared input validation rules.

The browser uses relative `/api` requests. Vercel forwards these to the Render API, allowing authentication cookies and API calls to use the same public frontend origin. Non-API routes fall back to the SPA, so direct post and profile links work after a refresh.

### Database design

Fragment uses exactly **two application collections**.

| Collection | Stored information                                                                                                                      |
| ---------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| `users`    | Public identity, normalized account details, password hash, revocable sessions, private bookmark references and notification read state |
| `posts`    | Author information, text, image metadata, embedded likes and comments, timestamps and content version                                   |

Images are stored in Cloudinary rather than as binary data in MongoDB. Engagement counts and notifications are derived from likes and comments in the existing records; no separate notifications or bookmarks collection is required.

Chronological queries use indexed cursor pagination. Ranked feeds use bounded queries over existing engagement data. Posts support up to 1,000 text characters and comments up to 500. Embedded arrays have explicit limits to prevent unbounded document growth: 5,000 likes and 1,000 comments per post, and 500 bookmarks per user.

## Security, reliability and accessibility

- Server-side authentication, ownership checks and shared input validation.
- Password hashing with scrypt; a 15-character minimum for new account passwords, generic login errors and login throttling.
- HttpOnly, SameSite session cookies with Secure enabled in production, origin checks on writes, security headers and no-store API responses.
- Public API responses exclude private account data and bookmark lists.
- Media signature and decoder validation; JPEG, PNG and WebP inputs up to 3 MiB, bounded dimensions and conversion to optimized WebP (up to 1,600 pixels per side) with original metadata stripped.
- Bounded API, password-derivation, multipart, image-decoding and upload workloads.
- Pending-write and stale-navigation guards, account-consistency checks and revision-aware draft cleanup.
- Controlled database/network error handling and recovery UI for unexpected frontend failures.
- Keyboard-accessible navigation and dialogs, visible focus states, readable responsive layouts and reduced-motion preferences.

Drafts are stored in the browser's IndexedDB, scoped to the signed-in account. They are not uploaded before publication and survive refreshes and reopening the same browser origin. Drafts do not sync across devices and are not encrypted at rest by the application.

## Project structure

```text
fragment/
├── frontend/              React application
│   ├── public/            Favicon and public assets
│   └── src/               Pages, components, hooks, styles and client API
├── backend/               Express API
│   ├── src/               Routes, controllers, models, services and middleware
│   ├── tests/             Automated backend tests
│   └── .env.example       Environment variable template
├── shared/                Shared validation policies
├── scripts/               Deployment configuration utilities
├── vercel.json            Frontend build, routing and security configuration
├── P6_AUDIT.md            Engineering audit and regression evidence
├── RELEASE.md             Deployment and acceptance instructions
├── package.json           Root workspace scripts
└── package-lock.json      Locked dependencies
```

## Run locally

### Prerequisites

- Node.js 24 or newer (24.x recommended)
- npm and Git
- MongoDB Atlas or a compatible MongoDB instance
- A Cloudinary account for image uploads

### 1. Clone and install

```sh
git clone https://github.com/k4rtikV/fragment.git
cd fragment
npm ci
```

Install dependencies from the repository root, not separately in each workspace.

### 2. Configure the backend

Copy `backend/.env.example` to `backend/.env`. On Windows PowerShell:

```powershell
Copy-Item backend/.env.example backend/.env
```

On macOS or Linux:

```sh
cp backend/.env.example backend/.env
```

Fill in the environment variables using your own service credentials.

| Variable                | Purpose / local value                                 |
| ----------------------- | ----------------------------------------------------- |
| `PORT`                  | `5000`                                                |
| `NODE_ENV`              | `development`                                         |
| `FRONTEND_ORIGIN`       | `http://localhost:5173`                               |
| `MONGODB_URI`           | MongoDB connection string for the `fragment` database |
| `JWT_SECRET`            | Randomly generated server-side session secret         |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name                                 |
| `CLOUDINARY_API_KEY`    | Cloudinary API key                                    |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret                                 |

Generate a strong secret locally:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Paste the output into `JWT_SECRET`. Allow your development machine's IP address in the Atlas network access settings and use a restricted database user.

All three Cloudinary variables can be left blank for text-only local development, but are required together for image publication and in production. Do not commit `.env` or expose private credentials to the frontend.

### 3. Start the application

```sh
npm run dev
```

- Frontend: [http://localhost:5173](http://localhost:5173)
- API: [http://localhost:5000/api/health](http://localhost:5000/api/health)
- Database readiness: [http://localhost:5000/api/ready](http://localhost:5000/api/ready)

The Vite development server proxies API requests to Express. MongoDB connects and the application ensures its indexes before the API begins listening.

## Testing and verification

Run the complete local check suite from the repository root:

```sh
npm run check
npm audit
```

| Check                         | Release-candidate result                                      |
| ----------------------------- | ------------------------------------------------------------- |
| ESLint and Prettier           | Passed                                                        |
| Automated tests               | 64 passed; 7 optional MongoDB integration tests skipped       |
| Production Vite build         | Passed                                                        |
| npm dependency audit          | 0 reported vulnerabilities at release review                  |
| Local browser regression      | Passed, including simulated delayed responses and local HTTPS |
| Live deployment smoke testing | Frontend, API, MongoDB and Cloudinary verified                |
| Physical mobile review        | Tested on Samsung Galaxy S25 (Android / Chromium)             |

Production acceptance also covered account creation/sign-in, posts and images, guest restrictions, likes, comments, bookmarks, cross-account notifications, theme switching, draft restoration and stale navigation. The mobile and authenticated flow results include manual testing.

The skipped database tests require a dedicated disposable MongoDB connection via `TEST_MONGODB_URI`. They create and remove temporary test databases; never point them at the production database. Live Atlas testing supplements, but does not replace, this optional automated integration suite.

See [P6_AUDIT.md](P6_AUDIT.md) for the detailed engineering review and regression results.

## Deployment and operational notes

The deployed environment uses Vercel, Render, MongoDB Atlas and Cloudinary on free-tier infrastructure.

- **Vercel:** repository root, Vite, install `npm ci`, build `npm run build`, output `frontend/dist`.
- **Render:** repository root, Node.js 24.x, build `npm ci`, start `npm start`, health check `/api/ready`.
- **MongoDB Atlas:** dedicated application database with two application collections.
- **Cloudinary:** server-side credentials; normalized assets delivered through Cloudinary.

The backend's `FRONTEND_ORIGIN` must exactly match the canonical deployed frontend origin. The checked-in `vercel.json` contains public routing configuration, not private credentials.

See [RELEASE.md](RELEASE.md) for the full deployment process, environment settings and acceptance checklist.

### Known limitations

- Free-tier hosting can incur cold starts, usage limits and service interruptions.
- Rate limits and workload admission controls are process-local, not distributed.
- The two-collection model and live ranking approach are appropriate for assignment-scale usage; larger deployments may need different data and indexing strategies.
- The name filter is a limited English-language identity policy, not comprehensive moderation. Email verification and password recovery are outside the current scope.
- Drafts remain local to a browser. Request guards reduce duplicate and stale actions but do not guarantee exactly-once writes across hard reloads or uncertain network failures. Refresh before retrying an uncertain write.
- The readiness endpoint checks database connection state, not the availability of every external dependency.

## Author

**Kartik Varma** — Full Stack Internship Assignment

[GitHub](https://github.com/k4rtikV) · [Live application](https://fragment-one-omega.vercel.app)
