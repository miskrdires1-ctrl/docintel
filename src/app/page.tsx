import Link from "next/link";
import {
  ArrowRight,
  CheckCircle2,
  Download,
  FileSearch,
  History,
  Lock,
  MessageSquareText,
  ScanText,
  Search,
  Sparkles,
  Table2,
  UploadCloud,
} from "lucide-react";
import { Logo } from "@/components/logo";
import { getCurrentUser } from "@/lib/auth";

const features = [
  {
    icon: UploadCloud,
    title: "PDF & image uploads",
    description: "Drag in invoices, contracts, receipts, statements or scanned pages. Up to 20 MB per file.",
  },
  {
    icon: ScanText,
    title: "OCR & text extraction",
    description: "Embedded text is read directly; scanned pages are rasterized and OCR'd automatically.",
  },
  {
    icon: Sparkles,
    title: "AI document summaries",
    description: "Every document gets a short brief covering what it is and the facts that matter.",
  },
  {
    icon: Table2,
    title: "Structured fields",
    description: "Names, dates, invoice numbers, totals and terms extracted into clean, exportable fields.",
  },
  {
    icon: Search,
    title: "Search across everything",
    description: "Full-text search over every page you have uploaded, with highlighted snippets.",
  },
  {
    icon: MessageSquareText,
    title: "Ask questions",
    description: "Ask about totals, deadlines or parties and get answers grounded in the document itself.",
  },
  {
    icon: Download,
    title: "CSV & Excel export",
    description: "Export extracted fields and text as CSV or a formatted multi-sheet workbook.",
  },
  {
    icon: Lock,
    title: "Accounts & permissions",
    description: "Company accounts with roles, per-document access and a complete activity history.",
  },
];

const steps = [
  {
    title: "Upload",
    description: "Drop PDFs or scanned images into the workspace. Files are stored privately with your account.",
  },
  {
    title: "Extract",
    description: "OCR, summarization and field extraction run automatically. Follow progress in real time.",
  },
  {
    title: "Search, ask, export",
    description: "Find any clause or figure, ask questions, and hand structured data to the rest of your tools.",
  },
];

export default async function LandingPage() {
  const user = await getCurrentUser();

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
                <Link href="/signup" className="btn-primary">
                  Get started
                </Link>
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
              <Sparkles size={12} /> AI Document Intelligence
            </span>
            <h1 className="mt-5 text-[40px] font-semibold leading-[1.1] tracking-tight text-ink-900 sm:text-[52px]">
              Turn any document into
              <span className="text-brand-600"> structured knowledge.</span>
            </h1>
            <p className="mt-5 max-w-xl text-[15px] leading-relaxed text-ink-500">
              DocIntel reads your PDFs, scans, invoices and contracts — extracting names, dates,
              totals and terms automatically, then answering questions in plain language.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href={user ? "/app" : "/signup"} className="btn-primary px-5 py-2.5 text-[15px]">
                {user ? "Open workspace" : "Start free"} <ArrowRight size={16} />
              </Link>
              <Link href="/login" className="btn-secondary px-5 py-2.5 text-[15px]">
                Sign in
              </Link>
            </div>
            <div className="mt-7 flex flex-wrap gap-x-5 gap-y-2 text-[12.5px] text-ink-500">
              {["Works with scanned PDFs", "Private by default", "CSV & Excel export"].map((item) => (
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
              <div className="grid grid-cols-[1.1fr_1fr]">
                <div className="border-r border-slate-100 bg-slate-50/60 p-4">
                  <div className="mx-auto max-w-[230px] rounded-lg border border-slate-200 bg-white p-4 shadow-sm">
                    <div className="flex items-center justify-between">
                      <span className="text-[9px] font-bold tracking-wide text-ink-800">
                        NORTHWIND SUPPLY
                      </span>
                      <span className="rounded bg-brand-50 px-1.5 py-0.5 text-[7.5px] font-bold tracking-widest text-brand-700">
                        INVOICE
                      </span>
                    </div>
                    <div className="mt-3 space-y-1.5">
                      <div className="h-1.5 w-24 rounded bg-slate-200" />
                      <div className="h-1.5 w-16 rounded bg-slate-100" />
                    </div>
                    <div className="mt-4 space-y-2">
                      {[["Invoice no.", "INV-2026-0142"], ["Date", "Mar 4, 2026"], ["Due", "Apr 3, 2026"]].map(
                        ([label, value]) => (
                          <div key={label} className="flex justify-between text-[7.5px]">
                            <span className="text-ink-400">{label}</span>
                            <span className="font-medium text-ink-700">{value}</span>
                          </div>
                        )
                      )}
                    </div>
                    <div className="mt-4 space-y-1.5">
                      {[88, 72, 80].map((width, index) => (
                        <div key={index} className="flex items-center justify-between gap-2">
                          <div className="h-1.5 rounded bg-slate-100" style={{ width: `${width}%` }} />
                          <div className="h-1.5 w-8 rounded bg-slate-200" />
                        </div>
                      ))}
                    </div>
                    <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-2">
                      <span className="text-[8px] font-semibold text-ink-600">Total due</span>
                      <span className="text-[10px] font-bold text-ink-900">$4,820.00</span>
                    </div>
                  </div>
                </div>
                <div className="space-y-3 p-4">
                  <p className="text-[9px] font-semibold uppercase tracking-[0.14em] text-ink-400">
                    Extracted fields
                  </p>
                  <div className="space-y-2">
                    {[
                      ["Vendor", "Northwind Supply Co."],
                      ["Invoice no.", "INV-2026-0142"],
                      ["Date", "March 4, 2026"],
                      ["Total", "$4,820.00"],
                    ].map(([label, value]) => (
                      <div key={label} className="rounded-md border border-slate-100 bg-white px-2 py-1.5">
                        <p className="text-[7.5px] uppercase tracking-wide text-ink-400">{label}</p>
                        <p className="truncate text-[10px] font-medium text-ink-800">{value}</p>
                      </div>
                    ))}
                  </div>
                  <div className="rounded-lg bg-brand-50/80 p-2.5">
                    <p className="flex items-center gap-1 text-[8.5px] font-semibold text-brand-700">
                      <Sparkles size={9} /> AI summary
                    </p>
                    <p className="mt-1 text-[9px] leading-relaxed text-ink-600">
                      Invoice from Northwind Supply Co. to Acme Studios, dated March 4, 2026.
                      Total due $4,820.00, payable by April 3.
                    </p>
                  </div>
                  <div className="rounded-lg border border-slate-100 bg-slate-50 p-2.5">
                    <p className="text-[8.5px] font-medium text-ink-500">What is the payment deadline?</p>
                    <p className="mt-1 text-[9px] leading-relaxed text-ink-700">
                      Payment is due on April 3, 2026 (Net 30).
                    </p>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-4 -left-4 hidden items-center gap-2 rounded-lg border border-slate-200 bg-white px-3 py-2 text-[11px] font-medium text-ink-600 shadow-lg sm:flex">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                <CheckCircle2 size={12} />
              </span>
              OCR complete · 12 fields extracted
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
              clause a search away.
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
            <Link href="/signup" className="btn-secondary">
              Try it with your own documents <ArrowRight size={15} />
            </Link>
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
              <ScanText size={15} className="text-brand-600" /> Tesseract OCR
            </span>
            <span className="inline-flex items-center gap-2">
              <Sparkles size={15} className="text-brand-600" /> Pluggable LLM provider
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
            <p className="mt-2 text-[14px] text-slate-300">
              Set up a workspace in a minute. The first account becomes the administrator.
            </p>
          </div>
          <div className="flex gap-3">
            <Link href={user ? "/app" : "/signup"} className="btn-primary px-5 py-2.5 text-[15px]">
              {user ? "Open workspace" : "Create your workspace"} <ArrowRight size={16} />
            </Link>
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
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center justify-between gap-4 border-t border-white/10 px-6 pt-8">
          <div className="flex items-center gap-3">
            <Logo dark />
            <span className="text-[12px] text-slate-400">AI Document Intelligence</span>
          </div>
          <p className="text-[12px] text-slate-400">
            Next.js · Tesseract OCR · PostgreSQL-ready · Cloudflare R2 storage
          </p>
        </div>
      </footer>
    </div>
  );
}
