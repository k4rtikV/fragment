# Fragment — release candidate and deployment

This document is for the approved Vercel (frontend), Render (API), MongoDB Atlas, and Cloudinary architecture. Deploy both npm workspaces from the repository root. Do not deploy only the frontend or backend subdirectory: both import shared validation, and the lockfile is at the root.

## 1. Prepare and check locally

From the repository root, use Node.js 24.x:

```sh
npm ci
npm run check
npm audit
```

Retain your existing local `backend/.env`; never commit it. Optional real MongoDB tests use a **disposable** test connection through `TEST_MONGODB_URI`; they create and remove uniquely named test databases. Do not use the real application database or credentials for those tests.

## 2. Create the Render service

Connect the GitHub repository, branch `main`. Choose a Node web service and the free instance for this assignment, leaving Root Directory blank (repository root).

| Setting           | Value                                                  |
| ----------------- | ------------------------------------------------------ |
| Build command     | `npm ci`                                               |
| Start command     | `npm start`                                            |
| Health check path | `/api/ready`                                           |
| Node version      | 24.x (set `NODE_VERSION` to an available 24.x version) |

Set these values in Render's environment settings, not in Git:

| Variable                | Value                                                                  |
| ----------------------- | ---------------------------------------------------------------------- |
| `NODE_ENV`              | `production`                                                           |
| `FRONTEND_ORIGIN`       | exact final HTTPS Vercel origin, with no path                          |
| `MONGODB_URI`           | Atlas connection string for a restricted Fragment database user        |
| `JWT_SECRET`            | fresh, randomly generated value; do not reuse another project's secret |
| `CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name                                                  |
| `CLOUDINARY_API_KEY`    | Cloudinary API key                                                     |
| `CLOUDINARY_API_SECRET` | Cloudinary API secret                                                  |

Render supplies PORT; do not hardcode it. Generate the session secret locally using:

```sh
node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))"
```

Allow the Render API's documented outbound IP ranges in your Atlas project's network access settings as appropriate. Use a dedicated database user with access limited to `fragment`; do not expose Atlas or Cloudinary credentials in the browser. If the final Vercel domain is not known yet, use a temporary valid HTTPS origin during service setup, then replace it with the actual domain and redeploy before testing writes.

The application intentionally requires all Cloudinary credentials in production because image publication is part of the assignment. Check the Render HTTPS URL ending in `.onrender.com`:

- `/api/health` should return JSON with `status: ok`.
- `/api/ready` should return JSON with `status: ready` after MongoDB connects. This checks connection state, not every downstream dependency.

## 3. Generate and deploy the Vercel configuration

Use your **actual** Render URL in this command:

```sh
node scripts/configure-vercel.js https://YOUR-ACTUAL-SERVICE.onrender.com
```

The script writes root `vercel.json` with API rewrites before the SPA fallback and content security headers. It validates the origin and refuses to overwrite an existing config; review any previously created file manually rather than discarding changes. Commit the generated config and push to GitHub. The Render URL is public configuration, not a secret.

Import the same GitHub repo into Vercel. Select Vite, repository root, Node 24.x, and use the project settings in the generated config: install `npm ci`, build `npm run build`, output `frontend/dist`. Do not add backend credentials or a cross-origin API environment variable to Vercel. The browser uses relative `/api` URLs; the proxy keeps requests and session cookies on the same frontend origin. A shared post URL loads the SPA after refresh. The generated policy allows the app's own assets, Cloudinary image delivery, and local blob previews.

Set Render's `FRONTEND_ORIGIN` to the exact canonical Vercel HTTPS origin and re-deploy Render. Preview domains are intentionally not automatically trusted. Use the canonical deployed frontend when testing signup/login. Do not disable Secure cookies or relax the origin check to fix a deployment mismatch.

The default `TRUST_PROXY_HOPS=1` is conservative. Verify the actual proxy chain and rate-limit behaviour in the deployed environment; do not blindly increase it or enable trust of all forwarded addresses. IP-level limits may group visitors behind intermediate proxies. Authentication and per-account mutation limits are still enforced.

## 4. Final deployed acceptance checklist

- Open the frontend URL; check `/api/health` and `/api/ready` through the Vercel URL as well as Render. An unknown `/api` route must return structured JSON 404, not index.html.
- Sign up with a disposable test account, sign in, refresh and open a direct post link. Confirm the cookie is Secure and HttpOnly and scoped to the frontend host; credentials must never appear in localStorage or client bundles.
- Publish text-only, image-only, and text+image posts; verify image preview, display and larger-image viewer on another account.
- Like/unlike, inspect liker list, add/delete a comment, bookmark, inspect private bookmarks and notifications; verify owners alone may edit or delete their posts.
- Verify images and long text fit mobile widths; check light/dark themes, collapsing/restoring a draft, and keyboard navigation.
- Confirm a guest can read a shared post URL in a new private window and cannot publish or interact without signing in.
- Sign out; confirm the session is revoked. In two tabs verify the correct account, and verify deletion/publication while leaving the page.
- Check Render logs for unexpected runtime errors. Remove disposable posts made solely for the demo. Do not delete existing user data or Cloudinary assets indiscriminately.

Render free instances can go idle; the first request after an idle period may be slow. Check the application shortly before presenting it. Do not claim production-grade uptime or unlimited operation on free-tier services.

Submit the canonical frontend URL and the GitHub repository URL using the assignment's actual submission instructions. This package does not submit anything or create live hosting services.

Official configuration references:

- https://vercel.com/docs/frameworks/frontend/vite
- https://vercel.com/docs/project-configuration/vercel-json
- https://vercel.com/docs/routing
- https://render.com/docs/deploy-node-express-app
- https://render.com/docs/health-checks
- https://render.com/docs/free
