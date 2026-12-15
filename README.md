# DocIntel — AI Document Intelligence Platform

Upload PDFs, scans, invoices and contracts; DocIntel extracts text (with OCR for scans), summarizes each document, pulls out key fields, makes everything searchable and answers questions about a document in plain language.

## Features

- **Uploads** — PDF, PNG, JPG, WEBP, TIFF, up to 50 MB per file and 20 files per batch, drag & drop with per-file progress. When R2 is configured the browser uploads directly to R2 via presigned PUT; otherwise files go through a multipart route to local disk. A **Reprocess** button re-runs any document.
- **OCR & live progress** — embedded PDF text via `unpdf`; scanned PDFs are rasterized (`pdf-to-img`) and OCR'd with Tesseract.js. The first `OCR_MAX_PAGES` pages (default 5) are OCR'd; extra pages are reported as truncated. Processing shows live stage progress (`OCR 2/5`, `Analyzing…`) in the UI.
- **AI summaries & structured extraction** — OpenAI-compatible LLM returns JSON validated with Zod (fields, line items, field confidence) with a deterministic regex/mock fallback. Extracts invoice/receipt numbers, dates, due dates, subtotal, tax, total, currency, vendor, customer, parties, effective date, term, payment terms, email, phone, address, fee, plus line items (description, quantity, unit price, amount).
- **Confidence & review workflow** — every field carries a confidence score, source (`regex`/`llm`/`user`) and verified flag. Fields are editable inline; documents are auto-flagged `needs_review` on low confidence, validation errors (total ≠ subtotal + tax, unparsable dates, due before date, invalid currency, negative totals, missing required template fields) and can be approved/rejected manually.
- **Duplicate detection** — SHA-256 file hash on upload plus vendor + invoice number + total matching across processed documents.
- **Extraction templates** — admins define extra fields per document type (name, label, required). Templates are passed to the LLM prompt and required fields that are missing flag the document.
- **Search** — full-text across extracted text, filenames, fields and tags with highlighted snippets. Filters: type, review status, processing status, owner (admin), tag, uploaded date range and total amount range. Saved searches live in the browser (localStorage).
- **Q&A** — per-document questions grounded in page-aware chunks with page citations. The dashboard adds **Ask across documents**: deterministic totals, spend by vendor, spend by month, overdue/due-soon invoices, largest/smallest, averages and counts computed from extracted fields.
- **Collaboration** — cookie session auth, `admin`/`member` roles, per-document access, tags, comments, full activity history, admin team page, account page with password change (other sessions are signed out).
- **Exports** — CSV, JSON and XLSX with Documents, Line items, Extracted fields (with confidence/source/verified) and extracted-text sheets. Bulk export selected documents from the Documents table.
- **Dashboard analytics** — spend by vendor, spend by month, invoices overdue/due soon, processing success rate, needs-review and duplicate counts.
- **Webhooks** — optional `document.processed` / `document.failed` POSTs to `WEBHOOK_URL`, signed with HMAC-SHA256 when `WEBHOOK_SECRET` is set (`X-DocIntel-Signature`).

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

These accounts are for local development only. Change them (or reset the database) before any real deployment. Public visitors can also open the read-only demo workspace with seeded documents without needing credentials.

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
| `AI_BASE_URL`, `AI_API_KEY`, `AI_MODEL` | Any OpenAI-compatible chat completions endpoint (OpenAI, or Google Gemini via `https://generativelanguage.googleapis.com/v1beta/openai`). Without `AI_API_KEY` the deterministic mock is used |
| `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY`, `R2_BUCKET` | Cloudflare R2 storage. Without these, files go to `data/uploads` and uploads use the multipart route |
| `OCR_MAX_PAGES` | Page cap for OCR of scanned PDFs (default `5`); extra pages set the truncated flag |
| `WEBHOOK_URL`, `WEBHOOK_SECRET` | Optional webhook receiver for `document.processed` / `document.failed`; the secret enables HMAC-SHA256 signing |
| `SIGNUP_MODE` | `open` (default), `allowlist` or `closed` — controls `/signup` and `POST /api/auth/signup` |
| `SIGNUP_ALLOWLIST` | Comma-separated emails or `@domain` entries allowed to sign up when `SIGNUP_MODE=allowlist` |
| `SIGNUP_MAX_USERS` | Optional total account cap enforced at sign-up |
| `DEMO_ENABLED` | Set to `false` to disable the read-only demo workspace and its buttons |
| `CONTACT_EMAIL` | Optional support email shown on the `/contact` page |

Health check: `GET /api/health` reports storage kind (`local`/`r2`) and AI mode (`mock`/`llm`).

## How processing works

1. Upload creates a `processing` document row. With R2, the browser gets a presigned PUT URL, uploads directly, then calls `/api/uploads/complete` (magic-byte, size and SHA-256 checks, duplicate lookup). Without R2, files are multipart-uploaded to `/api/documents`.
2. Processing is scheduled in the background: `after()` on Vercel serverless, an in-process queue locally. The document records its stage (`extracting` / `ocr` / `analyzing`) and per-page progress, which the UI polls.
3. Text extraction runs — PDF text layer first, OCR fallback for scans (progress + truncation at `OCR_MAX_PAGES`).
4. Heuristic extraction/classification runs, then the LLM (when configured) returns validated JSON for summary, fields, field confidence, docType and line items, merged with regex results. A template hint is included when the docType has template fields.
5. Validation and duplicate checks run; `issues`, `reviewStatus`, `fieldsMeta`, line items, page counts and duplicate link are saved in one transaction, with a `processed` activity entry and an optional webhook.
6. The document flips to `ready` (or `failed` with an error message). Reprocess re-runs steps 2–6 at any time.

On Vercel, `after()` keeps processing inside the same invocation, so uploads are bounded by the route's `maxDuration` — see `DEPLOYMENT.md`.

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
- **OCR:** first OCR run downloads Tesseract language data into `data/tessdata`; keep that directory on a persistent volume. OCR covers the first `OCR_MAX_PAGES` pages of a scanned PDF (default 5); more pages set the truncated flag and can be reprocessed after raising the limit.
- **AI:** mock mode is deterministic and good enough to demo, but real summarization/answering quality comes from a configured LLM.
- **Deferred roadmap items:** streaming Q&A responses, pgvector/tsvector indexes, folders, invites/sharing/assignee, API keys, email-to-upload, column-mapping presets, click-field→page highlight, OCR preprocessing with sharp and extra OCR languages (Arabic, Amharic). Field metadata, line items and issues are stored as JSON columns on `Document` rather than separate tables; `Comment`, `Tag` and `DocTemplate` are real tables.
- **Search:** substring matching with simple scoring — no stemming or fuzzy matching. Saved searches are stored in the browser only.
- **Demo workspace:** `POST /api/auth/demo` signs visitors into a shared `demo` role user (`demo@docintel.local`) that can read every seeded document, search, ask questions and export; uploads, edits, reviews, comments, templates and password changes are rejected with 403 and demo questions are not persisted.
- **Public pages:** `/` landing page (SEO + Open Graph image `/og.png`, favicon `/favicon.svg`), `/privacy`, `/terms`, `/contact`.
- **Security:** DB-backed httpOnly sessions, bcrypt passwords, magic-byte upload validation, per-document authorization, signed-out other sessions on password change, sign-up modes (`open` / `allowlist` / `closed`) and in-memory rate limits on login, sign-up and demo endpoints (per instance — use a shared store behind multiple instances). There is no email-based password reset, email verification or CSRF token yet.
- **Uploaded files** are served only through an authenticated proxy route (`/api/documents/[id]/file`); the storage bucket/directory is never public.
