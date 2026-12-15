import Link from "next/link";
import {
  ArrowRight,
  BadgeCheck,
  CheckCircle2,
  Download,
  FileSearch,
  History,
  MessageSquareText,
  PlayCircle,
  ScanText,
  ShieldAlert,
  Table2,
  Tag,
  UploadCloud,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth";
import { demoEnabled, signupMode } from "@/lib/signup-policy";

const features = [
  {
    icon: UploadCloud,
    title: "Bulk PDF & image uploads",
    description:
      "Drop in up to 20 files at once, 50 MB each. Originals go straight to Cloudflare R2 and process in the background with live progress and one-click reprocessing.",
  },
  {
    icon: ScanText,
    title: "English OCR & text extraction",
    description:
      "Text-layer PDFs are read directly; scanned pages are rasterized and OCR'd with Tesseract (English). Arabic and Amharic are not supported yet.",
  },
  {
    icon: Table2,
    title: "Fields & line items",
    description:
      "Invoice numbers, dates, totals, terms and party details come out as clean fields, and invoice line items land in a structured table you can export.",
  },
  {
    icon: BadgeCheck,
    title: "Review & approval workflow",
    description:
      "Every field shows its source and confidence score. Edit values inline, mark them verified, and move documents between needs review, approved and rejected.",
  },
  {
    icon: ShieldAlert,
    title: "Validation & duplicate flags",
    description:
      "Totals are checked against line items, bad dates or currency codes are flagged, and possible duplicates are detected by file hash or vendor + invoice number.",
  },
  {
    icon: MessageSquareText,
    title: "Search, cited answers & insights",
    description:
      "Full-text search over every page, questions answered with page citations, and cross-document insights such as spend by vendor or month and overdue invoices.",
  },
  {
    icon: Tag,
    title: "Templates, tags & comments",
    description:
      "Define required fields per document type, organise work with tags, leave review notes in comments, and follow each document's activity history.",
  },
  {
    icon: Download,
    title: "Exports & webhooks",
    description:
      "Export CSV, JSON or a multi-sheet Excel workbook with a dedicated Line items sheet and confidence columns. Bulk-export selected files and notify your systems via signed webhooks.",
  },
];

const steps = [
  {
    title: "Upload",
    description:
      "Drop PDFs or scanned images into the workspace — up to 20 files at once, 50 MB each. Originals are stored privately in Cloudflare R2.",
  },
  {
    title: "Extract & review",
    description:
      "OCR (English), field and line-item extraction, validation and duplicate checks run automatically. Review confidence scores and approve or flag documents.",
  },
  {
    title: "Search, ask, export",
    description:
      "Find any clause or figure, ask questions with page citations, review cross-document insights, then export as CSV, JSON or Excel.",
  },
];

const mockFields: { label: string; value: string; badge: string; low?: boolean }[] = [
  { label: "Vendor", value: "Northwind Supply Co.", badge: "Regex 65%", low: true },
  { label: "Invoice no.", value: "INV-2026-0142", badge: "Regex 88%" },
  { label: "Date", value: "March 4, 2026", badge: "Regex 80%" },
  { label: "Total", value: "$4,820.00", badge: "Regex 85%" },
];

const mockLineItems = [
  { description: "Premium copy paper (case)", qty: "12", unit: "$120.00", amount: "$1,440.00" },
  { description: "Archival storage boxes", qty: "20", unit: "$86.50", amount: "$1,730.00" },
  { description: "Desktop scanner stand", qty: "4", unit: "$412.50", amount: "$1,650.00" },
];

export default async function LandingPage() {
  const user = await getCurrentUser();
  const demo = demoEnabled();
  const openSignup = signupMode() !== "closed";

  return (
    <div className="min-h-screen bg-white">
      <header className="sticky top-0 z-30 border-b border-slate-100 bg-white/85 backdrop-blur">
        <div className="mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-6">
          <Logo />
          <nav className="hidden items-center gap-1 text-sm text-ink-600 md:flex">
            <a href="#features" className="rounded-lg px-3 py-2 hover:bg-slate-50 hover:text-ink-900">
              Features
            </a>
            <a href="#how" className="rounded-lg px-3 py-2 hover:bg-slate-50 hover:text-ink-900">
              How it works
            </a>
            <Link href="/contact" className="rounded-lg px-3 py-2 hover:bg-slate-50 hover:text-ink-900">
              Contact
            </Link>
          </nav>
          <div className="flex items-center gap-2">
            {user ? (
              <Link href="/app" className="btn-primary">
                Open workspace <ArrowRight size={15} />
              </Link>
            ) : (
              <>
                <Link href="/login" className="btn-ghost">
                  Sign in
                </Link>
                {demo ? (
                  <form action="/api/auth/demo" method="post">
                    <button type="submit" className="btn-primary">
                      <PlayCircle size={15} /> Try the demo
                    </button>
                  </form>
                ) : openSignup ? (
                  <Link href="/signup" className="btn-primary">
                    Create account
                  </Link>
                ) : null}
              </>
            )}
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden">
        <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[560px] bg-gradient-to-b from-brand-50 via-white to-white" />
        <div className="mx-auto grid w-full max-w-6xl items-center gap-14 px-6 pb-20 pt-16 lg:grid-cols-[1.05fr_1fr] lg:pt-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-brand-700">
              <ScanText size={12} /> Document intelligence workspace
            </span>
            <h1 className="mt-5 text-[40px] font-semibold leading-[1.1] tracking-tight text-ink-900 sm:text-[52px]">
              Turn documents into
              <span className="text-brand-600"> review-ready data.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-500">
              DocIntel reads your PDFs, scans, invoices and contracts — extracting fields, line
              items and totals, flagging anything that looks wrong, and answering questions with
              page citations.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              {user ? (
                <Link href="/app" className="btn-primary px-5 py-2.5 text-[15px]">
                  Open workspace <ArrowRight size={16} />
                </Link>
              ) : demo ? (
                <form action="/api/auth/demo" method="post">
                  <button type="submit" className="btn-primary px-5 py-2.5 text-[15px]">
                    <PlayCircle size={16} /> Try the demo
                  </button>
                </form>
              ) : openSignup ? (
                <Link href="/signup" className="btn-primary px-5 py-2.5 text-[15px]">
                  Create an account <ArrowRight size={16} />
                </Link>
              ) : null}
              <Link href="/login" className="btn-secondary px-5 py-2.5 text-[15px]">
                Sign in
              </Link>
            </div>
            <p className="mt-2.5 text-[12px] text-ink-400">
              {demo
                ? "No account needed — the demo opens a read-only workspace with seeded documents."
                : "Sign in with your workspace account to get started."}
            </p>
            <div className="mt-6 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-ink-500">
              {[
                "Up to 20 files at once, 50 MB each",
                "English OCR for scanned pages",
                "Files stored in Cloudflare R2",
                "CSV, JSON & Excel export",
              ].map((item) => (
                <span key={item} className="inline-flex items-center gap-1.5">
                  <CheckCircle2 size={14} className="text-emerald-500" /> {item}
                </span>
              ))}
            </div>
          </div>

          <div className="relative">
            <div className="pointer-events-none absolute -inset-8 -z-10 bg-gradient-to-tr from-brand-100/70 via-transparent to-brand-50 blur-2xl" />
            <div className="card overflow-hidden">
              <div className="flex items-center gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-2.5">
                <span className="h-2 w-2 rounded-full bg-red-300" />
                <span className="h-2 w-2 rounded-full bg-amber-300" />
                <span className="h-2 w-2 rounded-full bg-emerald-300" />
                <span className="ml-2 flex-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-[10px] text-ink-400">
                  docintel.local / documents / invoice-0142.pdf
                </span>
              </div>
              <div className="grid grid-cols-[0.72fr_1.28fr]">
                <div className="border-r border-slate-100 bg-slate-50/60 p-3">
                  <div className="mx-auto rounded-lg border border-slate-200 bg-white p-3 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[8px] font-bold tracking-wide text-ink-800">
                        NORTHWIND SUPPLY
                      </span>
                      <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[7px] font-bold tracking-widest text-brand-700">
                        INVOICE
                      </span>
                    </div>
                    <div className="mt-2.5 space-y-1.5">
                      {[
                        ["Invoice no.", "INV-2026-0142"],
                        ["Date", "Mar 4, 2026"],
                        ["Due", "Apr 3, 2026"],
                      ].map(([label, value]) => (
                        <div key={label} className="flex justify-between text-[7.5px]">
                          <span className="text-ink-400">{label}</span>
                          <span className="font-medium text-ink-700">{value}</span>
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 space-y-1.5">
                      {[80, 66, 74].map((width, index) => (
                        <div key={index} className="flex items-center justify-between gap-2">
                          <div className="h-1.5 rounded bg-slate-100" style={{ width: `${width}%` }} />
                          <div className="h-1.5 w-8 rounded bg-slate-200" />
                        </div>
                      ))}
                    </div>
                    <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2">
                      <span className="text-[8px] font-semibold text-ink-600">Total due</span>
                      <span className="text-[10px] font-bold text-ink-900">$4,820.00</span>
                    </div>
                  </div>
                </div>
                <div className="space-y-2.5 p-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-400">
                      Extracted fields
                    </p>
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-1.5 py-0.5 text-[8px] font-semibold text-amber-700 ring-1 ring-inset ring-amber-600/15">
                      <span className="h-1 w-1 rounded-full bg-amber-500" /> Needs review
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    {mockFields.map((field) => (
                      <div
                        key={field.label}
                        className={`rounded-md border px-2 py-1.5 ${
                          field.low
                            ? "border-amber-200 bg-amber-50/60"
                            : "border-slate-100 bg-white"
                        }`}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <p className="text-[7px] uppercase tracking-wide text-ink-400">
                            {field.label}
                          </p>
                          <span
                            className={`rounded px-1 py-0.5 text-[6.5px] font-medium ${
                              field.low
                                ? "bg-amber-100 text-amber-800"
                                : "bg-slate-100 text-ink-500"
                            }`}
                          >
                            {field.badge}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[9px] font-medium text-ink-800">
                          {field.value}
                        </p>
                      </div>
                    ))}
                  </div>

                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-[8.5px] font-semibold uppercase tracking-[0.12em] text-ink-400">
                        Line items
                      </p>
                      <span className="text-[7.5px] font-medium text-emerald-700">
                        Totals reconcile ✓
                      </span>
                    </div>
                    <div className="mt-1 overflow-hidden rounded-md border border-slate-200">
                      <table className="w-full text-left text-[8px]">
                        <thead className="bg-slate-50 text-[6.5px] uppercase tracking-wide text-ink-400">
                          <tr>
                            <th className="px-1.5 py-1 font-medium">Description</th>
                            <th className="px-1 py-1 text-right font-medium">Qty</th>
                            <th className="px-1 py-1 text-right font-medium">Unit</th>
                            <th className="px-1.5 py-1 text-right font-medium">Amount</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {mockLineItems.map((item) => (
                            <tr key={item.description}>
                              <td className="px-1.5 py-1 text-ink-700">{item.description}</td>
                              <td className="px-1 py-1 text-right text-ink-500">{item.qty}</td>
                              <td className="px-1 py-1 text-right text-ink-500">{item.unit}</td>
                              <td className="px-1.5 py-1 text-right font-medium text-ink-900">
                                {item.amount}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  <div className="rounded-lg bg-brand-50/80 p-2">
                    <p className="flex items-center gap-1 text-[8px] font-semibold text-brand-700">
                      Summary <span className="font-normal text-brand-600/70">· auto-generated</span>
                    </p>
                    <p className="mt-0.5 text-[8.5px] leading-relaxed text-ink-600">
                      Invoice from Northwind Supply Co. to Acme Studios, dated March 4, 2026. Total
                      due: $4,820.00, payable by April 3, 2026.
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-2">
                    <p className="text-[8px] font-medium text-ink-500">
                      What is the payment deadline?
                    </p>
                    <p className="mt-0.5 text-[8.5px] leading-relaxed text-ink-700">
                      Payment is due on April 3, 2026 (Net 30).{" "}
                      <span className="inline-flex items-center rounded bg-brand-50 px-1 py-0.5 align-middle text-[6.5px] font-semibold text-brand-700">
                        Page 1
                      </span>
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-4 -left-4 hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium text-ink-600 shadow-lg sm:flex">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 size={12} />
              </span>
              OCR complete · 12 fields · 3 line items
            </div>
          </div>
        </div>
      </section>

      <section id="features" className="border-t border-slate-100 bg-white py-20">
        <div className="mx-auto w-full max-w-6xl px-6">
          <div className="max-w-2xl">
            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
              Everything in one workspace
            </p>
            <h2 className="mt-3 text-[30px] font-semibold tracking-tight text-ink-900">
              Built for teams that run on paperwork
            </h2>
            <p className="mt-3 text-[15px] leading-relaxed text-ink-500">
              From the first upload to the final export, DocIntel keeps every figure, date and
              clause a search away — and tells you which values deserve a second look.
            </p>
          </div>
          <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature) => (
              <div key={feature.title} className="card p-5 transition-shadow hover:shadow-md">
                <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-50 text-brand-600">
                  <feature.icon size={17} strokeWidth={1.9} />
                </span>
                <h3 className="mt-4 text-[14px] font-semibold text-ink-900">{feature.title}</h3>
                <p className="mt-1.5 text-[12.5px] leading-relaxed text-ink-500">
                  {feature.description}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="how" className="border-t border-slate-100 bg-surface py-20">
        <div className="mx-auto w-full max-w-6xl px-6">
          <div className="flex flex-wrap items-end justify-between gap-6">
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-brand-600">
                How it works
              </p>
              <h2 className="mt-3 text-[30px] font-semibold tracking-tight text-ink-900">
                Three steps from file to answer
              </h2>
            </div>
            {demo ? (
              <form action="/api/auth/demo" method="post">
                <button type="submit" className="btn-secondary">
                  Try the demo workspace <ArrowRight size={15} />
                </button>
              </form>
            ) : openSignup ? (
              <Link href="/signup" className="btn-secondary">
                Create an account <ArrowRight size={15} />
              </Link>
            ) : null}
          </div>
          <div className="mt-10 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <div key={step.title} className="card relative p-6">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-ink-900 text-[13px] font-semibold text-white">
                  {index + 1}
                </span>
                <h3 className="mt-4 text-[15px] font-semibold text-ink-900">{step.title}</h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-ink-500">{step.description}</p>
              </div>
            ))}
          </div>
          <div className="mt-10 flex flex-wrap items-center gap-x-8 gap-y-3 rounded-xl border border-slate-200 bg-white px-6 py-4 text-[12.5px] text-ink-500">
            <span className="inline-flex items-center gap-2">
              <FileSearch size={15} className="text-brand-600" /> Full-text library search
            </span>
            <span className="inline-flex items-center gap-2">
              <History size={15} className="text-brand-600" /> Per-document activity history
            </span>
            <span className="inline-flex items-center gap-2">
              <ScanText size={15} className="text-brand-600" /> Tesseract OCR (English)
            </span>
            <span className="inline-flex items-center gap-2">
              <BadgeCheck size={15} className="text-brand-600" /> Built-in offline analyzer ·
              optional OpenAI-compatible LLM
            </span>
          </div>
        </div>
      </section>

      <section className="relative overflow-hidden bg-ink-900 py-16">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,rgba(44,123,216,0.28),transparent_55%)]" />
        <div className="relative mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-6 px-6">
          <div>
            <h2 className="text-[26px] font-semibold tracking-tight text-white">
              Your documents already contain the answers.
            </h2>
            <p className="mt-2 max-w-xl text-[14px] text-slate-300">
              Explore the read-only demo workspace with seeded invoices and contracts, or sign in to
              your own workspace.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {demo ? (
              <form action="/api/auth/demo" method="post">
                <button
                  type="submit"
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-[15px] font-medium text-white shadow-sm transition-colors hover:bg-brand-500"
                >
                  Try the demo <ArrowRight size={16} />
                </button>
              </form>
            ) : openSignup ? (
              <Link href="/signup" className="btn-primary px-5 py-2.5 text-[15px]">
                Create an account <ArrowRight size={16} />
              </Link>
            ) : null}
            <Link
              href="/login"
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-white/10"
            >
              Sign in
            </Link>
          </div>
        </div>
      </section>

      <footer className="bg-ink-900 pb-10 pt-2">
        <div className="mx-auto w-full max-w-6xl border-t border-white/10 px-6 pt-8">
          <div className="flex flex-wrap items-start justify-between gap-8">
            <div className="flex items-center gap-3">
              <Logo dark />
              <span className="text-[12px] text-slate-400">Document intelligence workspace</span>
            </div>
            <div className="flex flex-wrap items-center gap-x-6 gap-y-2 text-[12.5px] text-slate-300">
              <a href="#features" className="hover:text-white">
                Features
              </a>
              <a href="#how" className="hover:text-white">
                How it works
              </a>
              <Link href="/privacy" className="hover:text-white">
                Privacy
              </Link>
              <Link href="/terms" className="hover:text-white">
                Terms
              </Link>
              <Link href="/contact" className="hover:text-white">
                Contact
              </Link>
            </div>
          </div>
          <p className="mt-6 text-[12px] text-slate-400">
            Next.js · Tesseract OCR (English) · PostgreSQL · Cloudflare R2 storage
          </p>
        </div>
      </footer>
    </div>
  );
}
