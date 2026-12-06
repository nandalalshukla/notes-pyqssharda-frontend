# Deploy Sharda Social on Cloudflare Workers

Use **Workers with OpenNext**, with this frontend as the project root. A static
Pages export cannot preserve server authentication, protected PDF downloads,
API rewrites, or dynamic social pages. The Express/MongoDB backend remains on
its existing host; this configuration migrates the Next.js frontend.

The code is build-ready and fits the Free plan's asset and Worker size limits.
The private PDFs have been uploaded to Cloudinary and verified. Deployment
still needs the updated backend deployed first, Cloudflare account setup,
production variables, and verification against the real backend before switching DNS.

## What changed

- Removed the library music player and its MP3 assets (about 154.4 MiB).
- Added pinned OpenNext/Wrangler dependencies, configuration, build, preview,
  dry-run and deployment commands.
- Updated Next.js to a supported version and matched React/React DOM versions.
- Kept the routing helper as Edge `middleware.ts`: OpenNext's Node proxy
  implementation is experimental. Next.js emits a deprecation notice for this
  convention; the middleware still runs and preserves auth routing context.
- Protected notes/syllabus PDFs stream through the existing backend from
  authenticated Cloudinary assets. The frontend uses
  `/api/v1/resources/library-file` server-side after its authentication check.
  No local PDF filesystem or private-document R2 bucket is needed on Workers.
- Configured a separate R2 incremental cache and Durable Object revalidation
  queue for the app's existing time-based fetch caches.
- Added `DEPLOY_ENV=preview` support for noindex metadata and headers.
- Updated dependencies to resolve the audit's high-severity advisories.

## Account setup

Enable Workers and R2 in the intended Cloudflare account. R2 enrollment may
require billing details. Keep the cache bucket private, with no public custom
domain or `r2.dev` access: it may contain internal application data. R2 is now
used only for the OpenNext cache, not the library documents.

From `notesandpyqsharda-frontend`, using Node 22.16+ and the pinned pnpm version:

```sh
pnpm install --frozen-lockfile
pnpm exec wrangler login
pnpm exec wrangler r2 bucket create sharda-social-cache
```

The existing backend's Cloudinary credentials remain backend-only. The 43
non-empty local PDFs (115,986,601 bytes) were uploaded and checksum-verified as
48 authenticated raw assets. This Cloudinary account has a 10 MiB raw-file
limit, so documents larger than 8 MiB use several parts. The backend streams
the original bytes and handles ranges across those parts; unsigned Cloudinary
URLs are blocked. Parts and checksums are registered in backend
`src/data/libraryResources.ts`.

One original file, `Notes/BtechCS/2ndsem/Unit 2.1 MTH145 Probability.pdf`, is
zero bytes. It was excluded from the manifest and library listing. Replace
that source PDF and restore its listing before importing it.

To import later changes, run from `notesandpyqssharda-backend`:

```sh
pnpm library:upload             # dry-run; lists local PDFs
pnpm library:upload --upload    # upload changed documents and verify SHA-256
pnpm library:verify             # check access protection and actual byte ranges
```

The upload command saves a resumable manifest after each successful upload.
Existing content hashes reuse their identifiers. Commit the generated manifest
and deploy the backend before deploying the frontend. Do not put protected
PDFs or Cloudinary credentials in the frontend's public assets or environment.

## Build and runtime variables

Configure the following in **both** Workers Builds variables/secrets and the
deployed Worker's Variables and Secrets:

| Variable | Value |
| --- | --- |
| `BACKEND_ORIGIN` | The existing production backend's HTTPS origin, without `/api/v1` or a trailing slash |
| `DEPLOY_ENV` | `production` for live; `preview` for staging |

The API proxy at `app/api/proxy/[...path]/route.ts` reads `BACKEND_ORIGIN` at
runtime and derives the upstream Host from the backend URL. It streams request
and response bodies and preserves separate auth cookies. This replaces the
external rewrite that could forward the frontend Host and cause Cloudflare 1003.
For the existing backend use `https://notes-pyqssharda-backend.onrender.com`.
Store the runtime value as a Worker secret. `keep_vars: true` also preserves
runtime plain-text variables configured in the dashboard during deployment.
Set it for builds too, for server-side build work. The checked-in example and local `.env` use localhost;
that value will not work on a deployed Worker. Backend API keys, database
credentials and payment secrets remain on the backend.

For Cloudflare Git integration:

| Setting | Value |
| --- | --- |
| Worker name | `notes-pyqssharda-frontend`; must match both `name` and the `WORKER_SELF_REFERENCE` service in `wrangler.jsonc` |
| Root directory | `notesandpyqsharda-frontend` (or repo root if the frontend is its own repo) |
| Build command | `pnpm build:cloudflare && pnpm check:cloudflare` |
| Deploy command | `pnpm exec opennextjs-cloudflare deploy` |
| Node version | 22.16+; verified with Node 22 |
| Package manager | pnpm 10.28.0, from `packageManager` |

For manual deployment after account setup and variable configuration:

```sh
pnpm deploy:cloudflare
```

This builds, checks assets, performs a Wrangler deployment dry-run, then
deploys with OpenNext so its prerendered cache is populated correctly. Do not
replace the final deployment command with a plain `wrangler deploy`.

Build on Linux/macOS, WSL, or Cloudflare's Linux build environment. Native
Windows completed the Next.js build but hit OpenNext's symlink restriction.
Use a Linux filesystem for WSL dependencies rather than sharing Windows
`node_modules`.

## Local preview and production checks

```sh
pnpm preview:cloudflare
```

Local preview uses the configured backend for document delivery and local R2
for the Next.js cache. If the backend rejects its Origin, add the
exact preview origin to the **development backend's** allowed origins or set
its `FRONTEND_URL` accordingly. Production already allows
`https://www.sharda.social` and `https://sharda.social`. An arbitrary
`workers.dev` preview needs its exact origin allowed before testing sign-in;
do not allow every `workers.dev` host.

After the first staging deployment, verify sign-in, token refresh, logout,
protected inline/download PDFs, a multipart upload, Cloudinary image
optimization, and notification streaming against the real backend. Local unit
tests and a build do not establish production account, DNS, backend or cookie
configuration.

The `IMAGES` binding enables Cloudflare's Next.js image optimization. Its
transformations have separate pricing/quotas. R2 storage/operations and Durable
Objects also have their own included usage and limits.

Add Worker Custom Domains for `www.sharda.social` and `sharda.social` when ready
to switch traffic. Preserve the existing apex-to-www redirect and HTTPS. The
old Vercel hostname redirect is retained in Next.js; Vercel must keep serving
that old hostname for its redirect to remain reachable. Preview deployments
need `DEPLOY_ENV=preview` at build and runtime to avoid indexing duplicate sites.

## Limits and verification

Verified on 6 December 2026 using the final lockfile in Linux/WSL:

| Check | Result |
| --- | --- |
| Next.js compilation and TypeScript | Passed |
| OpenNext Worker packaging | Passed |
| Wrangler deployment dry-run | Passed; no deployment performed |
| Local Workers runtime | Public pages, Edge headers, private-file sign-in redirect, removed audio 404s, and apex-to-www redirect passed |
| Generated static files | 103 files, 5.39 MiB total |
| Largest static asset | 263,196 bytes (257 KiB), an existing PYQ PDF |
| Assets exceeding 25 MiB | None |
| Compressed Worker upload | 2,711.99 KiB (2.65 MiB); below the Free 3 MiB limit |
| Private PDFs | 43 non-empty files, 115,986,601 bytes; uploaded and checksum-verified on Cloudinary |
| Cloudinary access | Unsigned URLs blocked; actual single-part and cross-part byte ranges verified |

The 25 MiB limit applies to **each static asset**, not the total public folder.
`pnpm check:cloudflare` checks the actual `.open-next/assets` output, enforces
the free plan's 20,000-file cap, rejects private/audio/environment content in
that output, and runs Wrangler's dry-run to report Worker upload/gzip size.

Worker code has a separate compressed limit: 3 MiB on Free and 10 MiB on Paid.
Free also has a 10 ms CPU budget per invocation and 100,000 dynamic requests
per day; passing asset checks alone does not establish Free-plan suitability.
Paid starts at $5/month, before other product usage. Keep the site's real
traffic and SSR CPU usage in mind when choosing the plan.

The frontend tests cover backend PDF proxying and authentication failures.
Backend tests cover private downloads, cross-part ranges and invalid paths.
All 62 frontend tests passed. The backend suite passed with its optional MongoDB
integration test skipped, and the backend TypeScript build passed.
Targeted lint passed. Full-project lint
reported 29 errors and 34 warnings in existing dashboard/social/data code;
these remain cleanup work. The production dependency audit reported zero high
or critical advisories, with two moderate and one low advisory in build
tooling dependencies remaining.

Official references:

- [Cloudflare OpenNext deployment](https://developers.cloudflare.com/workers/framework-guides/web-apps/opennext/)
- [Worker and static asset limits](https://developers.cloudflare.com/workers/platform/limits/)
- [Workers pricing](https://developers.cloudflare.com/workers/platform/pricing/)
- [R2 pricing](https://developers.cloudflare.com/r2/pricing/)
- [OpenNext caching](https://opennext.js.org/cloudflare/caching)
- [Cloudflare image optimization](https://opennext.js.org/cloudflare/howtos/image)
