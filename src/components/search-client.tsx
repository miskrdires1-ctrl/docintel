"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Loader2, Search as SearchIcon } from "lucide-react";
import type { SearchResult } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { TypeBadge } from "@/components/badges";
import { Highlight } from "@/components/highlight";

const EXAMPLES = ["Northwind", "$4,820", "Net 30", "Master Services", "February 2026"];

function termsFrom(query: string) {
  return (query.toLowerCase().match(/[a-z0-9][a-z0-9$€£.,-]*/g) ?? [])
    .map((term) => term.replace(/[.,]+$/, ""))
    .filter((term) => term.length > 1);
}

export function SearchClient({ initialQuery }: { initialQuery: string }) {
  const [query, setQuery] = useState(initialQuery);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [typeFilter, setTypeFilter] = useState("all");

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      return;
    }
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?q=${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const data = (await res.json()) as { results?: SearchResult[] };
          setResults(data.results ?? []);
          setSearched(true);
        }
      } finally {
        setLoading(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [query]);

  const filtered = useMemo(
    () =>
      typeFilter === "all"
        ? results
        : results.filter((result) => (result.docType ?? "other") === typeFilter),
    [results, typeFilter]
  );

  const terms = termsFrom(query);

  return (
    <div>
      <div className="card p-4">
        <div className="relative">
          <SearchIcon
            size={16}
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-400"
          />
          <input
            autoFocus
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search names, amounts, dates, clauses…"
            className="input py-2.5 pl-10 pr-10 text-[14px]"
          />
          {loading && (
            <Loader2
              size={15}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 animate-spin text-ink-400"
            />
          )}
        </div>

        {query.trim().length < 2 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <span className="text-[11.5px] text-ink-400">Try:</span>
            {EXAMPLES.map((example) => (
              <button
                key={example}
                type="button"
                onClick={() => setQuery(example)}
                className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-[11.5px] text-ink-600 transition-colors hover:border-brand-300 hover:text-brand-700"
              >
                {example}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12.5px] text-ink-500">
          {searched ? (
            <>
              <span className="font-medium text-ink-800">{filtered.length}</span> result
              {filtered.length === 1 ? "" : "s"} for{" "}
              <span className="font-medium text-ink-800">“{query.trim()}”</span>
            </>
          ) : (
            "Search across the extracted text of every document you can access."
          )}
        </p>
        <select
          value={typeFilter}
          onChange={(event) => setTypeFilter(event.target.value)}
          className="input w-auto py-1.5 text-[12.5px]"
        >
          <option value="all">All types</option>
          <option value="invoice">Invoices</option>
          <option value="contract">Contracts</option>
          <option value="receipt">Receipts</option>
          <option value="statement">Statements</option>
          <option value="report">Reports</option>
          <option value="other">Other</option>
        </select>
      </div>

      <div className="mt-3 space-y-3">
        {filtered.map((result) => (
          <Link
            key={result.id}
            href={`/app/documents/${result.id}`}
            className="card group block p-4 transition-shadow hover:shadow-md"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-[14px] font-medium text-ink-900 group-hover:text-brand-700">
                  {result.filename}
                </p>
                <div className="mt-1 flex flex-wrap items-center gap-2">
                  <TypeBadge type={result.docType} />
                  <span className="text-[11px] text-ink-400">{formatDate(result.createdAt)}</span>
                </div>
              </div>
              <ChevronRight
                size={16}
                className="mt-1 shrink-0 text-ink-300 transition-colors group-hover:text-brand-600"
              />
            </div>
            <p className="mt-2.5 line-clamp-3 text-[12.5px] leading-relaxed text-ink-600">
              <Highlight text={result.snippet || result.summary || ""} terms={terms} />
            </p>
          </Link>
        ))}

        {searched && !loading && filtered.length === 0 && (
          <div className="card px-6 py-14 text-center">
            <p className="text-[14px] font-medium text-ink-900">No matches found</p>
            <p className="mt-1 text-[12.5px] text-ink-500">
              Try a vendor name, an amount like $4,820, or a clause such as “Net 30”.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
