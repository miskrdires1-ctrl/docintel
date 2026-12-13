"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { ChevronRight, Files, Search } from "lucide-react";
import type { DocListItem } from "@/lib/types";
import { FileTypeIcon, StatusBadge, TypeBadge } from "@/components/badges";
import { cn, formatBytes, formatDate } from "@/lib/utils";

const FILTERS = [
  { key: "all", label: "All" },
  { key: "ready", label: "Ready" },
  { key: "processing", label: "Processing" },
  { key: "failed", label: "Failed" },
];

export function DocumentsTable({
  initialDocs,
  isAdmin,
}: {
  initialDocs: DocListItem[];
  isAdmin: boolean;
}) {
  const [docs, setDocs] = useState(initialDocs);
  const [filter, setFilter] = useState("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    setDocs(initialDocs);
  }, [initialDocs]);

  useEffect(() => {
    if (!docs.some((doc) => doc.status === "processing")) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch("/api/documents", { cache: "no-store" });
        if (res.ok) setDocs((await res.json()) as DocListItem[]);
      } catch {
        // keep showing the current list
      }
    }, 3000);
    return () => clearInterval(timer);
  }, [docs]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return docs.filter((doc) => {
      if (filter !== "all" && doc.status !== filter) return false;
      if (!q) return true;
      const haystack = [
        doc.filename,
        doc.summary ?? "",
        doc.ownerName ?? "",
        ...Object.values(doc.fields),
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [docs, filter, query]);

  const counts = useMemo(
    () => ({
      all: docs.length,
      ready: docs.filter((doc) => doc.status === "ready").length,
      processing: docs.filter((doc) => doc.status === "processing").length,
      failed: docs.filter((doc) => doc.status === "failed").length,
    }),
    [docs]
  );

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
        <div className="relative w-full sm:w-64">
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

      {filtered.length ? (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-[13px]">
            <thead>
              <tr className="border-b border-slate-100 bg-slate-50/60 text-[11px] uppercase tracking-wide text-ink-400">
                <th className="px-4 py-2.5 font-medium">Document</th>
                <th className="px-3 py-2.5 font-medium">Type</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Fields</th>
                <th className="px-3 py-2.5 font-medium">Size</th>
                {isAdmin && <th className="px-3 py-2.5 font-medium">Owner</th>}
                <th className="px-3 py-2.5 font-medium">Added</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filtered.map((doc) => (
                <tr key={doc.id} className="group transition-colors hover:bg-slate-50/70">
                  <td className="max-w-[320px] px-4 py-3">
                    <Link href={`/app/documents/${doc.id}`} className="flex items-center gap-3">
                      <FileTypeIcon type={doc.docType} className="h-8 w-8" />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-ink-900 group-hover:text-brand-700">
                          {doc.filename}
                        </p>
                        <p className="mt-0.5 truncate text-[11.5px] text-ink-400">
                          {doc.summary ?? "Awaiting processing"}
                        </p>
                      </div>
                    </Link>
                  </td>
                  <td className="px-3 py-3">
                    <TypeBadge type={doc.docType} />
                  </td>
                  <td className="px-3 py-3">
                    <StatusBadge status={doc.status} />
                  </td>
                  <td className="px-3 py-3 text-ink-600">
                    {doc.status === "ready" ? Object.keys(doc.fields).length : "—"}
                  </td>
                  <td className="px-3 py-3 text-ink-500">{formatBytes(doc.size)}</td>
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
              ))}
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
              ? "Try a different status or clear the filter."
              : "Upload a PDF or scanned image above to get started."}
          </p>
        </div>
      )}
    </div>
  );
}
