# Deployment Guide

DocIntel runs as a single Node.js 24 process. Production needs a PostgreSQL database plus a persistent volume for local uploads (or Cloudflare R2), and an HTTPS URL.

## 1. Cloudflare R2 storage

R2 is optional — without it, files are stored on local disk under `data/uploads`. Use R2 for multi-instance or serverless-friendly storage.

1. In the Cloudflare dashboard: **R2 Object Storage → Manage R2 API Tokens → Create API token**, with *Object Read & Write* permission. Note the **Access Key ID**, **Secret Access Key**, and your **Account ID** (shown in the R2 overview / URL).
2. Set environment variables:

```bash
R2_ACCOUNT_ID=xxxxxxxxxxxxxxxx
R2_ACCESS_KEY_ID=xxxxxxxxxxxxxxxx
R2_SECRET_ACCESS_KEY=xxxxxxxxxxxxxxxx
R2_BUCKET=docintel
```

3. Create the bucket (either in the dashboard or via the script):

```bash
npm run setup:r2
```

The app talks to R2 through the S3 API (`@aws-sdk/client-s3`, endpoint `https://<account-id>.r2.cloudflarestorage.com`). It does not require Wrangler.

## 1b. Temporary public URL (Cloudflare Quick Tunnel)

For a quick shareable HTTPS URL without a server/host account, run the app locally and put a Cloudflare Quick Tunnel in front of it:

On Windows the included launcher does everything for you: double-click `view.cmd` (or `npm run share`). It starts the production server if needed, opens the Quick Tunnel, and prints the local and public URLs. `stop-share.cmd` stops both. Or run manually:

```bash
cloudflared tunnel --url http://localhost:3000
```

Cloudflare prints a `https://<random>.trycloudflare.com` URL that proxies to your machine. This is a preview only: it stays up only while both the app and `cloudflared` are running, and it is not a substitute for the deployments below. Files are still stored in R2 when `R2_*` is configured, and `APP_URL` should be set to the tunnel origin if you want secure cookies (the tunnel URL is HTTPS; adjust `APP_URL` accordingly after the URL is assigned, then restart the app).

## 2. Docker Compose (app + PostgreSQL)

`Dockerfile` and `docker-compose.yml` are included. On start the container generates the PostgreSQL Prisma client, runs `prisma db push` against `prisma/schema.postgres.prisma`, then starts `next start`.

```bash
docker compose up --build -d
```

Adjust before production:

- `docker-compose.yml`: change `POSTGRES_PASSWORD` / `DATABASE_URL`.
- Uncomment `R2_*` and/or `AI_*` variables as needed.
- `APP_URL` must be your public HTTPS origin.
- The `app-data` volume keeps SQLite fallback files and `data/tessdata` (Tesseract language data) across restarts.

Seed demo data once (optional, inside the running container):

```bash
docker compose exec app sh -c "npx tsx scripts/seed.ts"
```

> Docker is not installed in the environment this project was developed in, so the image has not been built locally. The build steps mirror the verified local `npm run build`.

## 3. Bare Node host

```bash
npm ci
npm run build
npm run setup          # or: npx prisma db push && npx tsx scripts/seed.ts

# Production schema (PostgreSQL):
npx prisma generate --schema prisma/schema.postgres.prisma
npx prisma db push --skip-generate --schema prisma/schema.postgres.prisma

npm start              # listens on $PORT, default 3000
```

Put Nginx/Caddy/Cloudflare in front for TLS, set `APP_URL=https://…`, and run behind a process manager (systemd, PM2, etc.).

## 3b. Vercel (serverless) + Neon Postgres

The project is Vercel-ready and runs at **https://docintel-pi.vercel.app** with a Neon Postgres database and the Cloudflare R2 bucket above.

1. Create a Neon project and copy its pooled connection string (`postgresql://…@ep-….neon.tech/neondb?sslmode=require`). Vercel functions have no persistent disk, so SQLite cannot be used there.
2. Create the Vercel project (framework preset: Next.js, root directory: repo root). Set environment variables for Production/Preview/Development:
   - `DATABASE_URL` — the Neon connection string
   - `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET`
3. Push the schema and seed from your machine:
   ```bash
   DATABASE_URL="postgresql://…" npx prisma generate --schema prisma/schema.postgres.prisma
   DATABASE_URL="postgresql://…" npx prisma db push --skip-generate --schema prisma/schema.postgres.prisma
   DATABASE_URL="postgresql://…" npx tsx --env-file=.env scripts/seed.ts   # R2_* still needed for file upload
   ```
4. Deploy: `vercel deploy --prod` (or connect the GitHub repo for auto-deploys).

Build/runtime adaptations already in the repo: `scripts/prisma-generate.mjs` selects the Postgres schema automatically when `DATABASE_URL` starts with `postgres`. On Vercel, uploads are processed in the background with `after()` from the upload route (the route sets `maxDuration = 120`), and the browser uploads directly to R2 via a presigned PUT URL (`/api/uploads/presign` → PUT → `/api/uploads/complete`) so the 4.5 MB body limit of the multipart route no longer caps file size. The OCR worker caches to `/tmp` and the gzipped English traineddata plus `tesseract.js-core` wasm are traced into the upload function via `outputFileTracingIncludes`; secure cookies are derived from Vercel's URL env vars. Optional environment variables: `OCR_MAX_PAGES` (OCR page cap, default 5), `WEBHOOK_URL` / `WEBHOOK_SECRET` (`document.processed` / `document.failed` webhooks with HMAC-SHA256 `X-DocIntel-Signature`), `SIGNUP_MODE` (`open` / `allowlist` / `closed`), `SIGNUP_ALLOWLIST`, `SIGNUP_MAX_USERS`, `DEMO_ENABLED` (set `false` to turn off the read-only demo workspace), `CONTACT_EMAIL` (shown on `/contact`). The live deployment sets `SIGNUP_MODE=closed` and relies on the read-only demo workspace (`POST /api/auth/demo`, role `demo`).

Vercel limits to know: multipart request bodies stay up to **4.5 MB** on Hobby (the UI uses direct-to-R2 presigned uploads when R2 is configured), background processing (OCR + AI + validation) must finish inside the 120 s `maxDuration`, and documents stuck in `processing` for over 5 minutes are marked failed (and can be reprocessed or deleted).

After pulling these changes onto an existing deployment, re-run `prisma db push` against Neon (step 3); the new columns and the `Comment`, `Tag` and `DocTemplate` tables are additive.

## 4. AI provider (optional)

Any OpenAI-compatible chat completions endpoint works. The live deployment uses Google Gemini through its OpenAI-compatible API:

```bash
AI_BASE_URL=https://generativelanguage.googleapis.com/v1beta/openai
AI_API_KEY=<Google AI Studio API key>
AI_MODEL=gemini-3.5-flash-lite
```

Or OpenAI:

```bash
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=sk-...
AI_MODEL=gpt-4o-mini
```

Model names depend on the key's account — `GET <AI_BASE_URL>/models` lists what is available (older Gemini models such as `gemini-2.5-flash` may be retired for newer keys). Without `AI_API_KEY` the deterministic mock provider is used — the app remains fully functional offline. Check `GET /api/health` → `"ai":"llm"` to confirm, and note that summaries, extraction and Q&A all fall back to the offline analyzer if the provider errors.

## 5. Checklist before going live

- [ ] `APP_URL` set to the HTTPS origin (enables `Secure` cookies).
- [ ] Demo accounts (`admin@docintel.local` / `alex@docintel.local`) deleted or their passwords changed — or start from a fresh database without seeding.
- [ ] `DATABASE_URL` points at managed PostgreSQL with backups.
- [ ] Persistent volume for `data/` mounted (uploads + `data/tessdata`), or R2 configured.
- [ ] Run **one** app instance for self-hosted setups (processing queue is in-process). On Vercel serverless, `after()` handles background processing per request.
- [ ] Choose `SIGNUP_MODE` (`closed` or `allowlist` for private deployments) and `DEMO_ENABLED`; in-memory rate limits guard login/signup/demo per instance, add a shared limiter and CSRF protection for larger public exposure.
- [ ] `GET /api/health` returns `ok`, expected `storage` and `ai` mode.
- [ ] `/privacy`, `/terms` and `/contact` reflect your operator details (`CONTACT_EMAIL`).

## Architecture notes

- **Storage abstraction** — `src/lib/storage.ts` switches between local disk and R2 based on `R2_*` variables. Both modes are verified end-to-end (local disk, and R2 against a live bucket: seed, proxy download, upload/processing, delete).
- **Dual Prisma schema** — SQLite for zero-setup dev (`prisma/schema.prisma`), PostgreSQL for production (`prisma/schema.postgres.prisma`). JSON payloads are stored as strings for cross-dialect compatibility.
- **File access** — uploads are served only through an authenticated route; neither the R2 bucket nor `data/uploads` should be public.
- **Sessions** — DB-backed, httpOnly, `sameSite=lax`, 30-day expiry with cleanup on login.
