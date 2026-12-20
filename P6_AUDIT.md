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
