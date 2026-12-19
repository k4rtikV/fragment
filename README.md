# Fragment

Pieces of everyday life.

A mini social sharing application built for the 3W full-stack internship assignment.

## Development status

P2 implements account creation, login, session persistence, logout and MongoDB-backed user data. Posts, media storage, engagement and the public feed will follow in the next development phases.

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

The frontend runs at http://localhost:5173 and forwards `/api` to Express at http://localhost:5000. The API connects to MongoDB and ensures the users collection indexes exist before it starts listening.

## Checks

```sh
npm run check
npm audit
```

The default suite runs independently of a remote database using an injected repository. The optional MongoDB adapter integration test requires a dedicated disposable MongoDB server connection via `TEST_MONGODB_URI`. It creates and removes a uniquely named test database; the test database user must have that permission. Do not provide production database credentials for this test.

## Architecture

The root uses npm workspaces to manage separate frontend and backend applications. Authentication uses a signed, HttpOnly cookie and bounded session records embedded inside the users collection. The planned production services are Vercel, Render, MongoDB Atlas and Cloudinary. Production API rewrites and the exact frontend origin will be configured during deployment.
