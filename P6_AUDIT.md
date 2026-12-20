# Phase 6.1–6.2 — PAR-SPR-MISC and input-hardening checkpoint

Baseline: P5.3, GitHub commit `d1c2003609146352c23dbc4e05c9e8e88e7bbe4f`. All 27 files in that commit were compared to the baseline and matched. This is a cumulative source snapshot, not a database migration.

## Findings and remediation

| Area            | Reproduced finding                                                                                                  | Remediation / retained behavior                                                                                                                                                                                                |
| --------------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Authentication  | Space-only and predictable signup passwords reached account creation.                                               | Shared strict signup schema, 15-character minimum for new accounts, 256-byte cap, visible text and basic predictable-password rejection. Existing valid login credentials are not subject to new signup strength requirements. |
| Identity        | Invisible/control-containing names, underscore-only usernames and prohibited names reached account creation.        | Shared server/browser name checks, common English prohibited terms plus normalization, case, digit and separator variants. Original username shape and uniqueness remain.                                                      |
| Login abuse     | An IP-only failed-login limit did not bound attempts at the same normalized account across different IPs.           | Retain the failed IP limit, add per-normalized-email failed-login limit (10 per 15 minutes) and total IP login limit (60 per 15 minutes). Signups retain their existing IP limit.                                              |
| Input integrity | Invisible-only posts/comments, embedded controls, lone surrogates and oversized padded text passed earlier schemas. | Validate raw length before trimming; reject invisible-only nonempty text, malformed Unicode and disruptive controls. Preserve ordinary spaces, line breaks, legitimate multilingual content and emoji.                         |
| Media integrity | Truncated files with valid signatures reached the upload adapter in the original HTTP tests.                        | Signature plus actual decoder validation; bounded image work and dimensions; orientation correction; static WebP normalization; original metadata stripped before upload. Never upload malformed content.                      |
| Media UI        | An unreadable file could replace a good attachment; broken delivery images had no inline retry.                     | Inspect selection before replacing draft, preserve old attachment on failure, disable publish while inspecting, handle corrupted restored attachments, retry fallback on broken feed/detail images.                            |
| Reliability     | Simulated MongoNetworkError returned generic 500.                                                                   | Safe structured 503, bounded connection/socket/queue wait times, distinguish uncertain writes. Retain newly uploaded image on ambiguous write outcome; known failures still clean up.                                          |
| Performance     | Unbounded decode dimensions and simultaneous decoding could consume excess memory.                                  | 3 MiB source cap, 24 MP/12,000-pixel-side cap, max 1,600-pixel output side, two simultaneous decode jobs. No extra Cloudinary upload or collection.                                                                            |
| Privacy         | Original image metadata could reach the external provider.                                                          | Re-encode on server before delivery to Cloudinary; no original filename or EXIF/ICC/XMP passed to media adapter. Existing previously published assets remain unchanged.                                                        |

## Existing features and architecture

The existing React/Express/MongoDB application remains intact. Models continue to declare only `users` and `posts`. No schemas require data migration, no new API route, and no new social feature are introduced. The existing public feed, text/image/both posts, likes and liker identities, comments, counts, public profiles, guest browsing, bookmarks, notifications, own-post actions, drafts, themes and navigation are retained. Chronological pagination remains indexed; live ranking and notifications retain bounded aggregation queries. Live ranking is not index-backed and scaling beyond assignment usage remains an engineering trade-off.

## Verification

- ESLint, Prettier, frontend production build and existing/new Node tests.
- Browser-driven integrated A/B/guest flow, compose/edit/delete, pagination, notifications, profiles, bookmarks, keyboard and theme interactions, P5 frame-by-frame draft/refresh regression and persistent browser profile restoration.
- Additional browser checks: invalid signup fields, incorrect and correct login, actual JPEG/PNG/WebP uploads through the in-memory media adapter, corrupt replacement, extreme aspect ratios, 1,000/500-character text limits, widths 320/375/768/1280, image delivery failure and retry; no uncaught page errors.
- Live npm dependency audit: zero reported vulnerabilities at time of testing.
- Existing dependency versions unchanged; Sharp 0.35.6 is new, with platform-specific optional packages in the lockfile. Run npm ci from project root.

## Boundaries and open follow-ups

- Real MongoDB integration: seven tests skipped because two disposable MongoDB binaries could not start in the execution environment (operation not permitted). No production Atlas or Cloudinary credentials were used. End-to-end Cloudinary and real MongoDB verification on the user's environment still required.
- Name filter is a bounded English identity policy, not comprehensive content moderation; both false positives and evasion remain possible. Existing names are not rewritten. No email verification or password reset feature introduced.
- Login rate limits are process-local; temporary account throttling can affect legitimate users. Distributed multi-instance throttling is outside assignment scope.
- Uncertain writes must not be automatically repeated; retained media may require operational reconciliation if the write did not commit. Old assets are not retroactively sanitized.
- Browser checks are Chromium-based; physical-device and deployed-environment verification remain open.
- P6.3 stale-navigation/concurrency audit and P6.4 CCRA final independent audit are separate pending gates. This checkpoint does not certify those areas or production readiness.

## Phase 6.3 — stale-navigation and request ownership

Baseline: GitHub commit `4d3004f5c3dfa38f5e21da45c3cad693873f7623`; all 31 changed-file blobs match the P6.2 snapshot.

- **Navigation ownership:** sign-in, signup, logout and post deletion capture the initiating route identity. A completed operation still updates shared data, but cannot force a redirect after a different navigation. An active detail deletion retains its normal redirect to the feed.
- **Pending writes:** post creation, post editing/deletion, likes, bookmarks, comment creation/deletion and auth submissions use account/action/target-scoped mutation keys (or the shared auth transition key). Pending state survives route remounts, and duplicate dispatches from cooperating views in the same tab are blocked. Notification read operations remain idempotent and independently usable.
- **Draft ownership:** the submitted text and attachment are a snapshot. Local draft records carry revisions; successful publication atomically removes only the matching revision. A remounted composer receives a publication-completion event and clears only its matching draft. Existing draft records without a revision remain readable. Newer drafts saved by another tab are not deleted.
- **Session ownership:** client requests whose results depend on an identity carry an expected-viewer header. The API compares it with the authenticated cookie session before carrying out the operation; mismatch returns a structured 409 with no mutation. The header is a consistency check, not an authentication credential or replacement for authorization. Legacy/direct clients without the header retain cookie-based authentication. Auth state revalidates on focus and cross-tab auth events; invalid/revoked-session reads no longer clear cookies that might have been replaced by a newer login. Cooperating tabs serialize auth operations using Web Locks when supported.
- **Interaction polish:** avatar links no longer stretch vertically to the height of a comment. Unknown network write outcomes advise refreshing before retrying.

### Verification

- Two added HTTP regression tests cover mismatched write and personalized-read identity, guest mismatch, no unintended post/comment/like mutations, proper viewer success, and invalid/revoked cookie reads that do not emit cookie-clearing responses.
- The existing Node suite plus the new tests: 57 passed, seven MongoDB integration tests skipped (local database runtime unavailable).
- Chromium with intentionally held successful API responses: composer remount during publish, no duplicate dispatch, successful draft cleanup, newer revision preserved from a second tab, pending like/bookmark across feed/detail navigation, comment remount and avatar geometry, deletion after navigation, logout after navigation, login after navigation, cookie switch with stale viewer mutation rejected and session revalidated. No uncaught page errors.
- Previous browser suites: P6.2 input/media checks, P5.2 persistent draft checks, and P5.3 frame-by-frame refresh/footer checks rerun successfully.
- ESLint, Prettier, and production Vite build passed; no new dependencies or collections.

### Manual acceptance on the real environment

1. Create a draft with text and image. Under DevTools Network throttling (e.g. Slow 4G), publish; promptly visit your profile and return to the feed. The pending composer remains disabled until the request completes. After successful publication, confirm one post and an empty composer.
2. On a post detail page, delete one of your own disposable test posts while throttled and immediately open another available page. The completed deletion must not redirect away from your newer destination. Verify normal same-view deletion still returns to the feed.
3. Repeat with like, bookmark, comment, and sign-in/sign-out. A pending action should not be available for duplicate submission after remount. Verify normal same-view auth behavior too.
4. Hover or focus a comment author's avatar; its outline remains circular even with multiline comments.
5. In two tabs of the same browser profile, change accounts in one and confirm the other revalidates on focus. Confirm existing drafts remain separated by account.

### Residual limitations

- These changes do not provide durable server-side exactly-once creation across a hard reload, independently submitted operations in separate tabs, or an ambiguous network failure. Refresh/check before retrying. Cross-tab auth locking requires Web Locks support; identity checks and focus/session revalidation remain the fallback.
- Published requests that the server already accepted are allowed to complete even if the user navigates or signs out. No write is automatically replayed under a new account.
- Atlas/Cloudinary, deployed environment, physical-device verification and the final P6.4 CCRA gate remain open. No production credentials or real user records were accessed.

## Phase 6.4 — CCRA and release candidate

Baseline: GitHub commit `037912a3f77d5ff04c029abac768999b0aa87494`; all 28 changed-file blobs verified against the P6.3 package.

### Final review and targeted remediation

| Area                  | Finding                                                                                                                                                   | Release candidate resolution                                                                                                                                                                                                                                                                                 |
| --------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Resource protection   | Per-IP authentication throttling did not cap simultaneous expensive password derivations; multipart buffering preceded the image decoder admission guard. | Admit at most two password derivations at a time, four connected multipart requests, two image decodes and four provider uploads per process. Reject excess work with controlled 503 responses. Bound all non-health API requests by IP before parsing/authentication; existing more specific limits remain. |
| Write integrity       | A MongoDB write concern error can follow a write that actually committed.                                                                                 | Treat write concern errors, retryable-write labels and known connection failures as potentially ambiguous. Retain the uploaded asset for reconciliation rather than deleting an image possibly referenced by a post.                                                                                         |
| Availability          | Liveness was always healthy even after losing MongoDB. Driver buffering could delay disconnected operations.                                              | Add uncached `/api/ready` based on connected state; retain liveness at `/api/health`; disable disconnected Mongoose buffering. Add bounded provider socket timeouts and a retry action for transient detail-page failures.                                                                                   |
| Privacy and transport | All successful personalized reads were uncached, but errors and miscellaneous responses did not uniformly carry this policy.                              | Apply no-store to every API response. Preserve HttpOnly/SameSite/Secure cookies, exact-origin mutation checks, and expected-viewer enforcement.                                                                                                                                                              |
| Frontend recovery     | A render/chunk failure could leave a blank screen; pending mutation caching held submitted data unnecessarily.                                            | Add a reload recovery boundary; shorten detached mutation retention to one second, clear editor mutation observer on completion, and retain pending state across route changes.                                                                                                                              |
| Release configuration | The Vercel rewrite and hosting configuration were not yet materialized because the real Render URL is not known.                                          | Include a validated config generator with same-origin API rewrite, SPA fallback and browser security headers, and a documented Render/Vercel/Atlas/Cloudinary setup. Production refuses incomplete or absent media credentials.                                                                              |

The review also inspected authorization filtering, private/public DTOs, session revocation and origin validation, schema allowlists, image sanitization and cleanup, indexes, bounded pagination, UI error handling, draft isolation, accessibility and responsive styles. No new collection, dependency, social feature, or data migration is needed. Existing rate limits, image handling, and stale-navigation protections still apply.

### Verification

- Final Node suite: 64 passed, seven real MongoDB integration tests skipped because the local MongoDB runtime was unavailable. The seven new release tests cover configuration, readiness, error headers/encoding, password admission, multipart admission, ambiguous write concern, deployment routing and outer API throttling (readiness and error handling are combined in one test).
- ESLint, Prettier, production Vite build, and current npm audit: zero failures / zero reported vulnerabilities.
- P6.3 held-response navigation and concurrent-write regression rerun, including draft restoration, cross-tab revision isolation and stale account rejection.
- P6.2 input/media regression rerun, including actual decoded JPEG/PNG/WebP bytes, oversized/corrupt files, long text, mobile widths and image retry.
- Local HTTPS simulation using the **built** frontend, local reverse proxy, generated CSP, in-memory repositories and fake media provider: sign-up, login/logout, real Secure/HttpOnly cookie flags, authenticated image posting and blob preview, post deep-link refresh, image lightbox, comments, likes, bookmarks, guest access, and API readiness/JSON error routing. No uncaught browser errors or CSP violations.
- No live service credentials, production database records or live Cloudinary storage were accessed. The local HTTPS proxy models the intended routing but does not prove Vercel or Render edge behaviour.

### Release gate

Code review and local release-candidate checks are complete. The remaining gate is deployed acceptance using actual service URLs, Atlas and Cloudinary. Follow `RELEASE.md`. Rate limits, concurrency guards and Web Locks are process- or browser-local; no distributed abuse protection, hard-reload exactly-once write guarantee or production uptime guarantee is implied. Health readiness is connection-state-based, not a complete dependency probe. Free-tier limitations and physical-device verification remain relevant.
