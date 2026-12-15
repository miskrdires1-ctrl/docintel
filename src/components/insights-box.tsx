"use client";

import { useState } from "react";
import Link from "next/link";
import { Loader2, Sparkles } from "lucide-react";

interface InsightResponse {
  answer: string;
  provider: string;
  documentIds: string[];
  documents: { id: string; filename: string }[];
  breakdown: { label: string; amount: number; count: number; documentId?: string }[];
}

const EXAMPLES = [
  "Total spend by vendor",
  "Spend by month",
  "What is overdue?",
  "Largest invoice",
  "How many invoices this year?",
];

export function InsightsBox() {
  const [question, setQuestion] = useState("");
  const [result, setResult] = useState<InsightResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function ask(text: string) {
    const trimmed = text.trim();
    if (trimmed.length < 2) return;
    setQuestion(trimmed);
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/insights/ask", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: trimmed }),
      });
      const data = (await res.json().catch(() => ({}))) as Partial<InsightResponse> & {
        error?: string;
      };
      if (!res.ok) {
        setError(data.error ?? "Could not answer that question.");
        return;
      }
      setResult(data as InsightResponse);
    } catch {
      setError("Could not reach the server. Please try again.");
    } finally {
      setLoading(false);
    }
  }

  const maxAmount = Math.max(1, ...(result?.breakdown ?? []).map((row) => Math.abs(row.amount)));

  return (
    <div className="card p-5">
      <div className="flex items-center gap-2">
        <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
          <Sparkles size={16} />
        </span>
        <div>
          <h2 className="text-[14px] font-semibold text-ink-900">Ask across documents</h2>
          <p className="text-[11.5px] text-ink-400">
            Totals, vendor rankings, monthly spend and due dates computed from extracted fields.
          </p>
        </div>
      </div>

      <form
        className="mt-3.5 flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void ask(question);
        }}
      >
        <input
          value={question}
          onChange={(event) => setQuestion(event.target.value)}
          placeholder="e.g. Total spend by vendor in 2026"
          className="input flex-1"
          maxLength={500}
        />
        <button type="submit" className="btn-primary" disabled={loading || question.trim().length < 2}>
          {loading ? <Loader2 size={15} className="animate-spin" /> : <Sparkles size={15} />}
          Ask
        </button>
      </form>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
        <span className="text-[11px] text-ink-400">Try:</span>
        {EXAMPLES.map((example) => (
          <button
            key={example}
            type="button"
            onClick={() => void ask(example)}
            disabled={loading}
            className="rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11.5px] text-ink-600 transition-colors hover:border-brand-300 hover:text-brand-700 disabled:opacity-50"
          >
            {example}
          </button>
        ))}
      </div>

      {error && (
        <p className="mt-3 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[12.5px] text-red-700">
          {error}
        </p>
      )}

      {result && !error && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50/60 p-4">
          <p className="whitespace-pre-line text-[13px] leading-relaxed text-ink-800">
            {result.answer}
          </p>

          {result.breakdown.length > 0 && (
            <div className="mt-3.5 space-y-1.5">
              {result.breakdown.slice(0, 6).map((row, index) => (
                <div key={`${row.label}-${index}`} className="flex items-center gap-2.5">
                  <span className="w-36 shrink-0 truncate text-[11.5px] text-ink-600 sm:w-48">
                    {row.label}
                  </span>
                  <span className="h-2 flex-1 overflow-hidden rounded-full bg-slate-200/70">
                    <span
                      className="block h-full rounded-full bg-brand-500"
                      style={{
                        width: `${Math.max(4, Math.round((Math.abs(row.amount) / maxAmount) * 100))}%`,
                      }}
                    />
                  </span>
                  <span className="w-24 shrink-0 text-right text-[11.5px] tabular-nums text-ink-600">
                    {row.amount.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                  </span>
                </div>
              ))}
            </div>
          )}

          {result.documents.length > 0 && (
            <div className="mt-3.5 flex flex-wrap items-center gap-1.5 border-t border-slate-200/70 pt-3">
              <span className="text-[11px] font-medium uppercase tracking-wide text-ink-400">
                Sources
              </span>
              {result.documents.map((doc) => (
                <Link
                  key={doc.id}
                  href={`/app/documents/${doc.id}`}
                  className="max-w-[220px] truncate rounded-full border border-slate-200 bg-white px-2.5 py-0.5 text-[11.5px] text-ink-600 transition-colors hover:border-brand-300 hover:text-brand-700"
                >
                  {doc.filename}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
