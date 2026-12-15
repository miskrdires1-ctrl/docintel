import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Logo } from "@/components/logo";

export function LegalLayout({
  title,
  updated,
  children,
}: {
  title: string;
  updated?: string;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen bg-white">
      <header className="border-b border-slate-100">
        <div className="mx-auto flex h-16 w-full max-w-3xl items-center justify-between px-6">
          <Logo />
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 hover:text-ink-800"
          >
            <ArrowLeft size={14} /> Back to home
          </Link>
        </div>
      </header>
      <main className="mx-auto w-full max-w-3xl px-6 py-12">
        <h1 className="text-[30px] font-semibold tracking-tight text-ink-900">{title}</h1>
        {updated && <p className="mt-1.5 text-[12.5px] text-ink-400">Last updated: {updated}</p>}
        <div className="mt-8 space-y-6 text-[13.5px] leading-relaxed text-ink-600">{children}</div>
      </main>
      <footer className="border-t border-slate-100">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center justify-between gap-3 px-6 py-6 text-[12px] text-ink-400">
          <span>DocIntel · Document intelligence workspace</span>
          <span className="flex gap-4">
            <Link href="/privacy" className="hover:text-ink-700">
              Privacy
            </Link>
            <Link href="/terms" className="hover:text-ink-700">
              Terms
            </Link>
            <Link href="/contact" className="hover:text-ink-700">
              Contact
            </Link>
          </span>
        </div>
      </footer>
    </div>
  );
}
