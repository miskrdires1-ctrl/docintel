"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  BookmarkPlus,
  ChevronRight,
  Loader2,
  RotateCcw,
  Search as SearchIcon,
  SlidersHorizontal,
  X,
} from "lucide-react";
import type { SearchResult } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { TypeBadge } from "@/components/badges";
import { Highlight } from "@/components/highlight";

const EXAMPLES = ["Northwind", "$4,820", "Net 30", "Master Services", "February 2026"];
const STORAGE_KEY = "docintel:saved-searches";

interface SavedSearch {
  id: string;
  name: string;
  query: string;
  type: string;
  review: string;
  status: string;
  ownerId: string;
  tag: string;
  from: string;
  to: string;
  min: string;
  max: string;
}

const EMPTY_FILTERS = {
  type: "all",
  review: "all",
  status: "",
  ownerId: "",
  tag: "",
  from: "",
  to: "",
  min: "",
  max: "",
};

type FilterState = typeof EMPTY_FILTERS;

function termsFrom(query: string) {
  return (query.toLowerCase().match(/[a-z0-9][a-z0-9$€£.,-]*/g) ?? [])
    .map((term) => term.replace(/[.,]+$/, ""))
    .filter((term) => term.length > 1);
}

function activeFilterCount(filters: FilterState) {
  let count = 0;
  if (filters.type !== "all") count++;
  if (filters.review !== "all") count++;
  if (filters.status) count++;
  if (filters.ownerId) count++;
  if (filters.tag.trim()) count++;
  if (filters.from) count++;
  if (filters.to) count++;
  if (filters.min.trim()) count++;
  if (filters.max.trim()) count++;
  return count;
}

export function SearchClient({
  initialQuery,
  isAdmin = false,
}: {
  initialQuery: string;
  isAdmin?: boolean;
}) {
  const [query, setQuery] = useState(initialQuery);
  const [filters, setFilters] = useState<FilterState>(EMPTY_FILTERS);
  const [showFilters, setShowFilters] = useState(false);
  const [results, setResults] = useState<SearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [owners, setOwners] = useState<{ id: string; name: string }[]>([]);
  const [saved, setSaved] = useState<SavedSearch[]>([]);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedSearch[];
        if (Array.isArray(parsed)) setSaved(parsed);
      }
    } catch {
      // ignore corrupt local storage
    }
  }, []);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    fetch("/api/team")
      .then((res) => (res.ok ? res.json() : null))
      .then((data: { users?: { id: string; name: string }[] } | null) => {
        if (!cancelled && data?.users) {
          setOwners(data.users.map((user) => ({ id: user.id, name: user.name })));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isAdmin]);

  function persist(next: SavedSearch[]) {
    setSaved(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // storage full or unavailable
    }
  }

  function updateFilter<K extends keyof FilterState>(key: K, value: FilterState[K]) {
    setFilters((prev) => ({ ...prev, [key]: value }));
  }

  const filterCount = activeFilterCount(filters);
  const trimmedQuery = query.trim();
  const shouldSearch = trimmedQuery.length >= 2 || filterCount > 0;

  useEffect(() => {
    if (!shouldSearch) {
      setResults([]);
      setSearched(false);
      setLoading(false);
      return;
    }
    let cancelled = false;
    setLoading(true);
    const params = new URLSearchParams();
    if (query.trim().length >= 2) params.set("q", query.trim());
    if (filters.type !== "all") params.set("type", filters.type);
    if (filters.review !== "all") params.set("review", filters.review);
    if (filters.status) params.set("status", filters.status);
    if (filters.ownerId) params.set("owner", filters.ownerId);
    if (filters.tag.trim()) params.set("tag", filters.tag.trim().replace(/^#/, ""));
    if (filters.from) params.set("from", filters.from);
    if (filters.to) params.set("to", filters.to);
    if (filters.min.trim()) params.set("min", filters.min.trim());
    if (filters.max.trim()) params.set("max", filters.max.trim());

    const timer = setTimeout(async () => {
      try {
        const res = await fetch(`/api/search?${params.toString()}`);
        if (res.ok && !cancelled) {
          const data = (await res.json()) as { results?: SearchResult[] };
          setResults(data.results ?? []);
          setSearched(true);
        }
      } catch {
        // keep previous results on network errors
      } finally {
        if (!cancelled) setLoading(false);
      }
    }, 350);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    shouldSearch,
    query,
    filters.type,
    filters.review,
    filters.status,
    filters.ownerId,
    filters.tag,
    filters.from,
    filters.to,
    filters.min,
    filters.max,
  ]);

  function resetAll() {
    setFilters(EMPTY_FILTERS);
    setQuery("");
  }

  function saveCurrent() {
    if (!shouldSearch) return;
    const parts: string[] = [];
    if (trimmedQuery) parts.push(`“${trimmedQuery}”`);
    if (filters.type !== "all") parts.push(filters.type);
    if (filters.review !== "all") parts.push(filters.review.replace("_", " "));
    if (filters.ownerId) parts.push(owners.find((o) => o.id === filters.ownerId)?.name ?? "owner");
    if (filters.tag.trim()) parts.push(`#${filters.tag.trim().replace(/^#/, "")}`);
    if (filters.status) parts.push(filters.status);
    if (filters.from || filters.to) parts.push(`${filters.from || "…"} → ${filters.to || "…"}`);
    if (filters.min.trim() || filters.max.trim()) {
      parts.push(`${filters.min.trim() || "0"}–${filters.max.trim() || "∞"}`);
    }
    const suggested = parts.join(" · ") || "Search";
    const name = window.prompt("Name this saved search:", suggested);
    if (!name?.trim()) return;
    const entry: SavedSearch = {
      id: `${Date.now()}`,
      name: name.trim().slice(0, 60),
      query,
      ...filters,
    };
    persist([entry, ...saved.filter((item) => item.name !== entry.name)].slice(0, 12));
  }

  function applySaved(entry: SavedSearch) {
    setQuery(entry.query);
    setFilters({
      type: entry.type ?? "all",
      review: entry.review ?? "all",
      status: entry.status ?? "",
      ownerId: entry.ownerId ?? "",
      tag: entry.tag ?? "",
      from: entry.from ?? "",
      to: entry.to ?? "",
      min: entry.min ?? "",
      max: entry.max ?? "",
    });
  }

  function removeSaved(id: string) {
    persist(saved.filter((item) => item.id !== id));
  }

  const terms = termsFrom(query);

  const resultCountLabel = useMemo(() => {
    if (!searched) return null;
    return results.length;
  }, [results, searched]);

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

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowFilters((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[12px] font-medium text-ink-600 transition-colors hover:border-brand-300 hover:text-brand-700"
          >
            <SlidersHorizontal size={13} />
            Filters
            {filterCount > 0 && (
              <span className="rounded-full bg-brand-600 px-1.5 text-[10.5px] font-semibold leading-4 text-white">
                {filterCount}
              </span>
            )}
          </button>
          {(filterCount > 0 || query.trim().length > 0) && (
            <button
              type="button"
              onClick={resetAll}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1.5 text-[12px] text-ink-500 transition-colors hover:text-ink-800"
            >
              <RotateCcw size={12} /> Clear all
            </button>
          )}
          {shouldSearch && (
            <button
              type="button"
              onClick={saveCurrent}
              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-medium text-brand-700 transition-colors hover:bg-brand-50"
            >
              <BookmarkPlus size={13} /> Save search
            </button>
          )}
        </div>

        {showFilters && (
          <div className="mt-3 grid gap-3 rounded-lg border border-slate-200 bg-slate-50/60 p-3.5 sm:grid-cols-2 lg:grid-cols-3">
            <label className="block">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-400">
                Type
              </span>
              <select
                value={filters.type}
                onChange={(event) => updateFilter("type", event.target.value)}
                className="input py-1.5 text-[12.5px]"
              >
                <option value="all">All types</option>
                <option value="invoice">Invoices</option>
                <option value="contract">Contracts</option>
                <option value="receipt">Receipts</option>
                <option value="statement">Statements</option>
                <option value="report">Reports</option>
                <option value="other">Other</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-400">
                Review status
              </span>
              <select
                value={filters.review}
                onChange={(event) => updateFilter("review", event.target.value)}
                className="input py-1.5 text-[12.5px]"
              >
                <option value="all">Any review state</option>
                <option value="needs_review">Needs review</option>
                <option value="approved">Approved</option>
                <option value="rejected">Rejected</option>
              </select>
            </label>

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-400">
                Processing status
              </span>
              <select
                value={filters.status}
                onChange={(event) => updateFilter("status", event.target.value)}
                className="input py-1.5 text-[12.5px]"
              >
                <option value="">Ready only</option>
                <option value="processing">Processing</option>
                <option value="failed">Failed</option>
              </select>
            </label>

            {isAdmin && (
              <label className="block">
                <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-400">
                  Owner
                </span>
                <select
                  value={filters.ownerId}
                  onChange={(event) => updateFilter("ownerId", event.target.value)}
                  className="input py-1.5 text-[12.5px]"
                >
                  <option value="">Anyone</option>
                  {owners.map((owner) => (
                    <option key={owner.id} value={owner.id}>
                      {owner.name}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label className="block">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-400">
                Tag
              </span>
              <input
                value={filters.tag}
                onChange={(event) => updateFilter("tag", event.target.value)}
                placeholder="e.g. q1-renewal"
                className="input py-1.5 text-[12.5px]"
              />
            </label>

            <div className="block">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-400">
                Uploaded between
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  type="date"
                  value={filters.from}
                  onChange={(event) => updateFilter("from", event.target.value)}
                  className="input min-w-0 flex-1 py-1.5 text-[12px]"
                  aria-label="Uploaded from"
                />
                <span className="text-ink-400">–</span>
                <input
                  type="date"
                  value={filters.to}
                  onChange={(event) => updateFilter("to", event.target.value)}
                  className="input min-w-0 flex-1 py-1.5 text-[12px]"
                  aria-label="Uploaded to"
                />
              </div>
            </div>

            <div className="block">
              <span className="mb-1 block text-[11px] font-medium uppercase tracking-wide text-ink-400">
                Total amount
              </span>
              <div className="flex items-center gap-1.5">
                <input
                  inputMode="decimal"
                  value={filters.min}
                  onChange={(event) => updateFilter("min", event.target.value)}
                  placeholder="Min"
                  className="input min-w-0 flex-1 py-1.5 text-[12.5px]"
                  aria-label="Minimum total"
                />
                <span className="text-ink-400">–</span>
                <input
                  inputMode="decimal"
                  value={filters.max}
                  onChange={(event) => updateFilter("max", event.target.value)}
                  placeholder="Max"
                  className="input min-w-0 flex-1 py-1.5 text-[12.5px]"
                  aria-label="Maximum total"
                />
              </div>
            </div>
          </div>
        )}

        {query.trim().length < 2 && filterCount === 0 && (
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

      {saved.length > 0 && (
        <div className="mt-3 flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11.5px] text-ink-400">
            <Bookmark size={12} /> Saved:
          </span>
          {saved.map((entry) => (
            <span
              key={entry.id}
              className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-white py-0.5 pl-2.5 pr-1 text-[11.5px] text-ink-600"
            >
              <button
                type="button"
                onClick={() => applySaved(entry)}
                className="max-w-[220px] truncate transition-colors hover:text-brand-700"
                title={entry.name}
              >
                {entry.name}
              </button>
              <button
                type="button"
                onClick={() => removeSaved(entry.id)}
                aria-label={`Remove saved search ${entry.name}`}
                className="rounded-full p-0.5 text-ink-300 transition-colors hover:bg-slate-100 hover:text-ink-600"
              >
                <X size={11} />
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[12.5px] text-ink-500">
          {searched ? (
            <>
              <span className="font-medium text-ink-800">{resultCountLabel}</span> result
              {resultCountLabel === 1 ? "" : "s"}
              {trimmedQuery.length >= 2 ? (
                <>
                  {" "}
                  for <span className="font-medium text-ink-800">“{trimmedQuery}”</span>
                </>
              ) : null}
              {filterCount > 0 && (
                <span className="text-ink-400">
                  {" "}
                  · {filterCount} filter{filterCount === 1 ? "" : "s"} active
                </span>
              )}
            </>
          ) : (
            "Search across the extracted text of every document you can access, or narrow with filters."
          )}
        </p>
      </div>

      <div className="mt-3 space-y-3">
        {results.map((result) => (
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

        {searched && !loading && results.length === 0 && (
          <div className="card px-6 py-14 text-center">
            <p className="text-[14px] font-medium text-ink-900">No matches found</p>
            <p className="mt-1 text-[12.5px] text-ink-500">
              Try a vendor name, an amount like $4,820, or relax one of the filters.
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
