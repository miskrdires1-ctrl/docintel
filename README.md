# DocIntel — AI Document Intelligence Platform

Upload PDFs, scans, invoices and contracts; DocIntel extracts text (with OCR for scans), summarizes each document, pulls out key fields, makes everything searchable and answers questions about a document in plain language.

## Features

- **PDF & image uploads** — PDF, PNG, JPG, WEBP, TIFF, up to 20 MB per file, drag & drop with per-file progress.
- **OCR & text extraction** — embedded PDF text via `unpdf`; scanned PDFs are rasterized (`pdf-to-img`) and OCR'd with Tesseract.js. Images are OCR'd directly.
- **AI summaries** — every document gets a short brief. Uses an OpenAI-compatible LLM when `AI_API_KEY` is set, otherwise a deterministic local mock (works fully offline).
- **Structured fields** — invoice/receipt numbers, dates, due dates, totals, currency, vendor, customer, parties, effective date, term, payment terms, email, phone, address, fee.
- **Full-text search** — across extracted text, filenames and fields, with highlighted snippets and type filters.
- **Ask questions** — per-document Q&A grounded in the document text; history is saved.
- **Accounts & permissions** — cookie session auth, `admin`/`member` roles, per-document access (members see only their own files), full activity history, admin-only team page.
- **Export** — CSV (UTF-8 BOM for Excel) and multi-sheet XLSX (overview, fields, extracted text).

## Stack

| Layer      | Choice                                                        |
| ---------- | ------------------------------------------------------------- |
| Frontend   | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4 |
| Backend    | Next.js route handlers (Node runtime)                         |
| Database   | SQLite via Prisma (dev) · PostgreSQL via Prisma (production)  |
| Storage    | Local disk by default · Cloudflare R2 via S3 API              |
| OCR        | unpdf + pdf-to-img + tesseract.js                             |
| AI         | Any OpenAI-compatible chat completions API · mock fallback    |

## Quickstart

Requires **Node.js 24**.

```bash
npm install        # also runs prisma generate
cp .env.example .env
npm run setup      # prisma db push + seed demo data
npm run dev        # http://localhost:3000
```

Demo accounts created by the seed:

| Role          | Email                 | Password      |
| ------------- | --------------------- | ------------- |
| Administrator | `admin@docintel.local` | `Admin12345!` |
| Member        | `alex@docintel.local`  | `Member12345!` |

Change these before any real deployment. Login page has one-click fill buttons for both.

## How to see it

- **Locally:** open **http://localhost:3000** while the server is running (`npm run dev`, or the launcher below).
- **One click — local + public HTTPS URL (Windows):** double-click **`view.cmd`** in the project folder (or run `npm run share`). It starts the production server, opens a Cloudflare Quick Tunnel, and prints both:
  - `Local:  http://localhost:3000`
  - `Public: https://<random>.trycloudflare.com`
- **Stop sharing:** double-click **`stop-share.cmd`**.

The public tunnel URL is temporary: it changes on each launch and stays online only while the server and `cloudflared` are running. Uploaded files always go to Cloudflare R2 when `R2_*` is configured. See `DEPLOYMENT.md` for permanent hosting.

## Scripts

| Command             | What it does                                            |
| ------------------- | ------------------------------------------------------- |
| `npm run dev`       | Dev server                                              |
| `npm run build`     | `prisma generate` + production build                    |
| `npm start`         | Production server                                       |
| `npm run setup`     | Create the SQLite schema and seed demo data             |
| `npm run db:push`   | Push the Prisma schema without reseeding                |
| `npm run db:seed`   | Reset and reseed demo data                              |
| `npm run setup:r2`  | Create the configured R2 bucket (`R2_*` env required)   |

## Configuration

See `.env.example`. Everything except `DATABASE_URL` and `APP_URL` is optional.

| Variable | Purpose |
| --- | --- |
| `DATABASE_URL` | `file:../data/app.db` locally; a `postgresql://` URL in production |
| `APP_URL` | Public origin. Cookies are marked `secure` only for `https://` URLs |
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | OpenAI-compatible LLM. Without `AI_API_KEY` the deterministic mock is used |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Cloudflare R2 storage. Without these, files go to `data/uploads` |

Health check: `GET /api/health` reports storage kind (`local`/`r2`) and AI mode (`mock`/`llm`).

## How processing works

1. Upload stores the file (disk or R2) and creates a `processing` document row.
2. An in-process queue (concurrency 1) extracts text — PDF text layer first, OCR fallback for scans.
3. Heuristic extraction/classification runs, then optionally the LLM refines summary and fields (JSON mode, 45 s timeout, silent fallback to heuristics).
4. The document flips to `ready` (or `failed` with an error message), with `processed`/`failed` activity entries.
5. The UI polls while processing is in flight.

This queue assumes a **single app instance** — see `DEPLOYMENT.md`.

## Project structure

```
prisma/            schema.prisma (SQLite) · schema.postgres.prisma (PostgreSQL)
scripts/           seed.ts · r2-setup.ts
src/app/           pages (marketing, auth, /app workspace) and /api route handlers
src/components/    UI components (uploader, tables, detail tabs, search, sidebar…)
src/lib/           auth · storage · ocr · extract · ai · process · search · export · audit
data/              local uploads, tessdata cache, SQLite file (gitignored)
```

## Notes & limitations

- **Docker:** `Dockerfile` and `docker-compose.yml` are provided, but Docker is not installed in the dev environment where this was built, so the image has not been built locally. Instructions are in `DEPLOYMENT.md`.
- **OCR:** first OCR run downloads Tesseract language data into `data/tessdata`; keep that directory on a persistent volume. OCR covers the first 5 pages of a scanned PDF.
- **AI:** mock mode is deterministic and good enough to demo, but real summarization/answering quality comes from a configured LLM.
- **Search:** substring matching with simple scoring — no stemming or fuzzy matching.
- **Security:** MVP-grade sessions (DB-backed, httpOnly cookies), bcrypt passwords, magic-byte upload validation, per-document authorization. There is no rate limiting, password reset, email verification or CSRF token — add those before exposing to the public internet.
- **Uploaded files** are served only through an authenticated proxy route (`/api/documents/[id]/file`); the storage bucket/directory is never public.
