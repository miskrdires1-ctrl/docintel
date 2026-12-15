"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowUp,
  Braces,
  ChevronLeft,
  ChevronRight,
  Download,
  Files,
  Loader2,
  Search,
  Trash2,
} from "lucide-react";
import type { DocListItem } from "@/lib/types";
import {
  FileTypeIcon,
  ReviewBadge,
  StatusBadge,
  TypeBadge,
  processingLabel,
} from "@/components/badges";
import { cn, formatBytes, formatDate } from "@/lib/utils";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "ready", label: "Ready" },
  { key: "processing", label: "Processing" },
  { key: "failed", label: "Failed" },
];

type SortKey = "name" | "type" | "status" | "size" | "created";
const PAGE_SIZE = 25;

function SortHeader({
  label,
  sortKey,
  active,
  dir,
  onSort,
  className,
}: {
  label: string;
  sortKey: SortKey;
  active: SortKey;
  dir: "asc" | "desc";
  onSort: (key: SortKey) => void;
  className?: string;
}) {
  const isActive = active === sortKey;
  return (
    <th className={cn("px-3 py-2.5 font-medium", className)}>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          "inline-flex items-center gap-1 uppercase tracking-wide transition-colors hover:text-ink-700",
          isActive && "text-ink-700"
        )}
      >
        {label}
        {isActive &&
          (dir === "asc" ? <ArrowUp size={11} /> : <ArrowDown size={11} />)}
      </button>
    </th>
  );
}

export function DocumentsTable({
  initialDocs,
  isAdmin,
  readOnly = false,
}: {
  initialDocs: DocListItem[];
  isAdmin: boolean;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const [docs, setDocs] = useState(initialDocs);
  const [filter, setFilter] = useState("all");
  const [reviewFilter, setReviewFilter] = useState("all");
  const [tagFilter, setTagFilter] = useState("all");
  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("created");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    setDocs(initialDocs);
  }, [initialDocs]);

  const hasProcessing = docs.some((doc) => doc.status === "processing");
  useEffect(() => {
    if (!hasProcessing) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/documents", { cache: "no-store" });
        if (res.ok) {
          const next = (await res.json()) as DocListItem[];
          setDocs(next);
          if (!next.some((doc) => doc.status === "processing")) router.refresh();
        }
      } catch {
        // keep showing the current list
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [hasProcessing, router]);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    for (const doc of docs) for (const tag of doc.tags) set.add(tag.name);
    return Array.from(set).sort();
  }, [docs]);

  const counts = useMemo(
    () => ({
      all: docs.length,
      ready: docs.filter((doc) => doc.status === "ready").length,
      processing: docs.filter((doc) => doc.status === "processing").length,
      failed: docs.filter((doc) => doc.status === "failed").length,
    }),
    [docs]
  );

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = docs.filter((doc) => {
      if (filter !== "all" && doc.status !== filter) return false;
      if (reviewFilter !== "all" && doc.reviewStatus !== reviewFilter) return false;
      if (tagFilter !== "all" && !doc.tags.some((tag) => tag.name === tagFilter)) return false;
      if (!q) return true;
      const haystack = [
        doc.filename,
        doc.summary ?? "",
        doc.ownerName ?? "",
        ...doc.tags.map((tag) => tag.name),
        ...Object.values(doc.fields),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });

    const statusRank: Record<string, number> = { processing: 0, failed: 1, ready: 2 };
    const dir = sortDir === "asc" ? 1 : -1;
    return list.sort((a, b) => {
      switch (sortKey) {
        case "name":
          return a.filename.localeCompare(b.filename) * dir;
        case "type":
          return (a.docType ?? "").localeCompare(b.docType ?? "") * dir;
        case "status":
          return ((statusRank[a.status] ?? 3) - (statusRank[b.status] ?? 3)) * dir;
        case "size":
          return (a.size - b.size) * dir;
        default:
          return a.createdAt.localeCompare(b.createdAt) * dir;
      }
    });
  }, [docs, filter, reviewFilter, tagFilter, query, sortKey, sortDir]);

  useEffect(() => {
    setPage(1);
  }, [filter, reviewFilter, tagFilter, query, sortKey, sortDir]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const currentPage = Math.min(page, pageCount);
  const paged = filtered.slice((currentPage - 1) * PAGE_SIZE, currentPage * PAGE_SIZE);

  const selectableOnPage = paged.filter((doc) => doc.status === "ready");
  const allOnPageSelected =
    selectableOnPage.length > 0 && selectableOnPage.every((doc) => selected.has(doc.id));
  const selectedReady = docs.filter((doc) => selected.has(doc.id) && doc.status === "ready");

  function toggleSort(key: SortKey) {
    if (sortKey === key) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortKey(key);
      setSortDir(key === "name" || key === "type" ? "asc" : "desc");
    }
  }

  function toggleOne(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  function togglePage() {
    setSelected((prev) => {
      const next = new Set(prev);
      if (allOnPageSelected) for (const doc of selectableOnPage) next.delete(doc.id);
      else for (const doc of selectableOnPage) next.add(doc.id);
      return next;
    });
  }

  async function bulkExport(format: "csv" | "xlsx" | "json") {
    const ids = selectedReady.map((doc) => doc.id);
    if (!ids.length) return;
    setBusy(`export-${format}`);
    try {
      const res = await fetch("/api/export", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ids, format }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        window.alert(data.error ?? "Export failed.");
        return;
      }
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `docintel-export-${new Date().toISOString().slice(0, 10)}.${format}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
    } catch {
      window.alert("Could not reach the server. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  async function bulkDelete() {
    const ids = Array.from(selected);
    if (!ids.length) return;
    const ok = window.confirm(
      `Delete ${ids.length} document${ids.length === 1 ? "" : "s"}? Files, extracted data and question history will be removed. This cannot be undone.`
    );
    if (!ok) return;
    setBusy("delete");
    try {
      const results = await Promise.all(
        ids.map((id) => fetch(`/api/documents/${id}`, { method: "DELETE" }))
      );
      const failed = results.filter((res) => !res.ok).length;
      setSelected(new Set());
      if (failed) window.alert(`${failed} document(s) could not be deleted.`);
      const res = await fetch("/api/documents", { cache: "no-store" });
      if (res.ok) setDocs((await res.json()) as DocListItem[]);
      router.refresh();
    } catch {
      window.alert("Could not reach the server. Please try again.");
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="card overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <div className="flex flex-wrap items-center gap-1">
          {FILTERS.map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setFilter(item.key)}
              className={cn(
                "rounded-lg px-3 py-1.5 text-[12.5px] transition-colors",
                filter === item.key
                  ? "bg-brand-50 font-medium text-brand-700"
                  : "text-ink-500 hover:bg-slate-50 hover:text-ink-800"
              )}
            >
              {item.label}
              <span className="ml-1.5 text-[11px] text-ink-400">
                {counts[item.key as keyof typeof counts]}
              </span>
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={reviewFilter}
            onChange={(event) => setReviewFilter(event.target.value)}
            className="input w-auto py-1.5 text-[12px]"
            aria-label="Filter by review status"
          >
            <option value="all">Any review</option>
            <option value="needs_review">Needs review</option>
            <option value="approved">Approved</option>
            <option value="rejected">Rejected</option>
          </select>
          {allTags.length > 0 && (
            <select
              value={tagFilter}
              onChange={(event) => setTagFilter(event.target.value)}
              className="input w-auto py-1.5 text-[12px]"
              aria-label="Filter by tag"
            >
              <option value="all">Any tag</option>
              {allTags.map((tag) => (
                <option key={tag} value={tag}>
                  #{tag}
                </option>
              ))}
            </select>
          )}
          <div className="relative w-full sm:w-56">
            <Search
              size={14}
              className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-400"
            />
            <input
              className="input py-1.5 pl-8"
              placeholder="Filter documents…"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
          </div>
        </div>
      </div>

      {selected.size > 0 && (
        <div className="flex flex-wrap items-center gap-2 border-b border-brand-100 bg-brand-50/60 px-4 py-2.5">
          <span className="text-[12.5px] font-medium text-brand-800">
            {selected.size} selected
          </span>
          <span className="text-[11.5px] text-brand-700/70">
            ({selectedReady.length} ready to export)
          </span>
          <div className="ml-auto flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              className="btn-secondary py-1.5 text-[12px]"
              disabled={!selectedReady.length || busy !== null}
              onClick={() => bulkExport("xlsx")}
            >
              {busy === "export-xlsx" ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Download size={13} />
              )}
              Excel
            </button>
            <button
              type="button"
              className="btn-secondary py-1.5 text-[12px]"
              disabled={!selectedReady.length || busy !== null}
              onClick={() => bulkExport("csv")}
            >
              {busy === "export-csv" ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Download size={13} />
              )}
              CSV
            </button>
            <button
              type="button"
              className="btn-secondary py-1.5 text-[12px]"
              disabled={!selectedReady.length || busy !== null}
              onClick={() => bulkExport("json")}
            >
              {busy === "export-json" ? (
                <Loader2 size={13} className="animate-spin" />
              ) : (
                <Braces size={13} />
              )}
              JSON
            </button>
            {!readOnly && (
              <button
                type="button"
                className="btn-danger py-1.5 text-[12px]"
                disabled={busy !== null}
                onClick={bulkDelete}
              >
                {busy === "delete" ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : (
                  <Trash2 size={13} />
                )}
                Delete
              </button>
            )}
            <button
              type="button"
              className="px-2 py-1.5 text-[12px] text-ink-500 hover:text-ink-800"
              onClick={() => setSelected(new Set())}
            >
              Clear
            </button>
          </div>
        </div>
      )}

      {filtered.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wide text-ink-400">
                <th className="w-10 px-4 py-2.5">
                  <input
                    type="checkbox"
                    aria-label="Select all ready documents on this page"
                    checked={allOnPageSelected}
                    onChange={togglePage}
                    disabled={selectableOnPage.length === 0}
                    className="h-3.5 w-3.5 rounded border-slate-300 align-middle accent-brand-600"
                  />
                </th>
                <SortHeader
                  label="Document"
                  sortKey="name"
                  active={sortKey}
                  dir={sortDir}
                  onSort={toggleSort}
                />
                <SortHeader
                  label="Type"
                  sortKey="type"
                  active={sortKey}
                  dir={sortDir}
                  onSort={toggleSort}
                />
                <SortHeader
                  label="Status"
                  sortKey="status"
                  active={sortKey}
                  dir={sortDir}
                  onSort={toggleSort}
                />
                <SortHeader
                  label="Size"
                  sortKey="size"
                  active={sortKey}
                  dir={sortDir}
                  onSort={toggleSort}
                />
                {isAdmin && <th className="px-3 py-2.5 font-medium">Owner</th>}
                <SortHeader
                  label="Added"
                  sortKey="created"
                  active={sortKey}
                  dir={sortDir}
                  onSort={toggleSort}
                />
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {paged.map((doc) => {
                const checked = selected.has(doc.id);
                return (
                  <tr
                    key={doc.id}
                    className={cn(
                      "group transition-colors hover:bg-slate-50/70",
                      checked && "bg-brand-50/40"
                    )}
                  >
                    <td className="px-4 py-3">
                      <input
                        type="checkbox"
                        aria-label={`Select ${doc.filename}`}
                        checked={checked}
                        onChange={() => toggleOne(doc.id)}
                        disabled={doc.status !== "ready"}
                        className="h-3.5 w-3.5 rounded border-slate-300 accent-brand-600 disabled:opacity-30"
                      />
                    </td>
                    <td className="max-w-[320px] px-3 py-3">
                      <Link href={`/app/documents/${doc.id}`} className="flex items-center gap-3">
                        <FileTypeIcon type={doc.docType} className="h-8 w-8" />
                        <div className="min-w-0">
                          <p className="flex items-center gap-1.5 truncate font-medium text-ink-900 group-hover:text-brand-700">
                            <span className="truncate">{doc.filename}</span>
                            {doc.duplicateOfId && (
                              <span className="shrink-0 rounded bg-orange-50 px-1.5 py-0.5 text-[10px] font-medium text-orange-700 ring-1 ring-inset ring-orange-600/15">
                                Duplicate
                              </span>
                            )}
                          </p>
                          <p className="mt-0.5 flex flex-wrap items-center gap-1.5 truncate text-[11.5px] text-ink-400">
                            {doc.summary ?? "Awaiting processing"}
                          </p>
                          {doc.tags.length > 0 && (
                            <div className="mt-1 flex flex-wrap items-center gap-1">
                              {doc.tags.slice(0, 4).map((tag) => (
                                <span
                                  key={tag.id}
                                  className="rounded bg-slate-100 px-1.5 py-0.5 text-[10.5px] text-ink-500"
                                >
                                  #{tag.name}
                                </span>
                              ))}
                            </div>
                          )}
                        </div>
                      </Link>
                    </td>
                    <td className="px-3 py-3">
                      <TypeBadge type={doc.docType} />
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-col items-start gap-1">
                        <StatusBadge status={doc.status} />
                        {doc.status === "processing" && (
                          <span className="text-[10.5px] text-amber-700">
                            {processingLabel(doc)}
                          </span>
                        )}
                        {doc.status === "ready" && doc.reviewStatus !== "approved" && (
                          <ReviewBadge status={doc.reviewStatus} />
                        )}
                        {doc.status === "ready" &&
                          doc.reviewStatus === "approved" &&
                          doc.truncated && (
                            <span className="text-[10.5px] text-sky-700">OCR truncated</span>
                          )}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-3 py-3 text-ink-500">
                      {formatBytes(doc.size)}
                    </td>
                    {isAdmin && (
                      <td className="px-3 py-3 text-ink-500">{doc.ownerName ?? "—"}</td>
                    )}
                    <td className="whitespace-nowrap px-3 py-3 text-ink-500">
                      {formatDate(doc.createdAt)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <Link
                        href={`/app/documents/${doc.id}`}
                        className="inline-flex items-center text-ink-300 transition-colors group-hover:text-brand-600"
                        aria-label={`Open ${doc.filename}`}
                      >
                        <ChevronRight size={16} />
                      </Link>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="flex flex-col items-center px-6 py-14 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-100 text-ink-400">
            <Files size={20} strokeWidth={1.8} />
          </span>
          <p className="mt-3 text-[14px] font-medium text-ink-900">
            {docs.length ? "No documents match your filters" : "No documents yet"}
          </p>
          <p className="mt-1 max-w-sm text-[12.5px] text-ink-500">
            {docs.length
              ? "Try a different status, review state or tag."
              : "Upload a PDF or scanned image above to get started."}
          </p>
        </div>
      )}

      {pageCount > 1 && (
        <div className="flex items-center justify-between border-t border-slate-100 px-4 py-2.5 text-[12px] text-ink-500">
          <span>
            {(currentPage - 1) * PAGE_SIZE + 1}–
            {Math.min(currentPage * PAGE_SIZE, filtered.length)} of {filtered.length}
          </span>
          <div className="flex items-center gap-1">
            <button
              type="button"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-ink-500 transition-colors hover:bg-slate-50 disabled:opacity-40"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={currentPage <= 1}
              aria-label="Previous page"
            >
              <ChevronLeft size={14} />
            </button>
            <span className="px-2">
              Page {currentPage} of {pageCount}
            </span>
            <button
              type="button"
              className="flex h-7 w-7 items-center justify-center rounded-md border border-slate-200 text-ink-500 transition-colors hover:bg-slate-50 disabled:opacity-40"
              onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
              disabled={currentPage >= pageCount}
              aria-label="Next page"
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
