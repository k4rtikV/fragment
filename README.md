# Fragment

Pieces of everyday life.

A mini social sharing application built for the 3W full-stack internship assignment.

## Development status

P1 establishes the frontend and backend foundation, local API proxy, theme tokens and automated checks. Account creation, posts, comments, likes and remote service integrations follow in subsequent phases.

## Prerequisites

- Node.js 24 or newer
- npm
- Git

## Local setup

Run the commands from the repository root.

```sh
npm ci
npm run dev
```

The frontend runs at http://localhost:5173 and forwards `/api` to the Express server at http://localhost:5000. The foundation health check does not require a database.

The backend configuration template is `backend/.env.example`. Copy it to `backend/.env` when configuring MongoDB and Cloudinary in the next phases. Never commit real secrets.

## Checks

```sh
npm run check
npm audit
```

`check` runs linting, format checks, backend tests and the production frontend build.

## Architecture

The root uses npm workspaces to manage separate `frontend` and `backend` applications. The planned production services are Vercel, Render, MongoDB Atlas and Cloudinary. Production API rewrites will be configured using the deployed Render URL.
