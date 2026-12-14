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

## 4. AI provider (optional)

Any OpenAI-compatible endpoint works:

```bash
AI_BASE_URL=https://api.openai.com/v1
AI_API_KEY=sk-...
AI_MODEL=gpt-4o-mini
```

Without `AI_API_KEY` the deterministic mock provider is used — the app remains fully functional offline. Check `GET /api/health` → `"ai":"llm"` to confirm.

## 5. Checklist before going live

- [ ] `APP_URL` set to the HTTPS origin (enables `Secure` cookies).
- [ ] Demo accounts (`admin@docintel.local` / `alex@docintel.local`) deleted or their passwords changed — or start from a fresh database without seeding.
- [ ] `DATABASE_URL` points at managed PostgreSQL with backups.
- [ ] Persistent volume for `data/` mounted (uploads + `data/tessdata`), or R2 configured.
- [ ] Run exactly **one** app instance: the processing queue is in-process. Horizontal scaling needs an external queue (Redis/SQS) added to `src/lib/process.ts`.
- [ ] Consider rate limiting and CSRF protection before public exposure (none included).
- [ ] `GET /api/health` returns `ok`, expected `storage` and `ai` mode.

## Architecture notes

- **Storage abstraction** — `src/lib/storage.ts` switches between local disk and R2 based on `R2_*` variables. Both modes are verified end-to-end (local disk, and R2 against a live bucket: seed, proxy download, upload/processing, delete).
- **Dual Prisma schema** — SQLite for zero-setup dev (`prisma/schema.prisma`), PostgreSQL for production (`prisma/schema.postgres.prisma`). JSON payloads are stored as strings for cross-dialect compatibility.
- **File access** — uploads are served only through an authenticated route; neither the R2 bucket nor `data/uploads` should be public.
- **Sessions** — DB-backed, httpOnly, `sameSite=lax`, 30-day expiry with cleanup on login.
