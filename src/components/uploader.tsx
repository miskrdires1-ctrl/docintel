"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  CloudUpload,
  FilePlus2,
  Loader2,
  TriangleAlert,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const ACCEPT =
  ".pdf,.png,.jpg,.jpeg,.webp,.tif,.tiff,application/pdf,image/png,image/jpeg,image/webp,image/tiff";

interface UploadItem {
  id: string;
  name: string;
  status: "uploading" | "done" | "error";
  message?: string;
}

export function Uploader() {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [items, setItems] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);

  async function uploadFiles(fileList: FileList | File[]) {
    const files = Array.from(fileList);
    if (!files.length || busy) return;

    setBusy(true);
    const queued = files.map((file) => ({
      uploadId: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
      file,
    }));

    setItems((previous) => [
      ...previous.filter((item) => item.status !== "done"),
      ...queued.map((entry) => ({
        id: entry.uploadId,
        name: entry.file.name,
        status: "uploading" as const,
      })),
    ]);

    for (const entry of queued) {
      const form = new FormData();
      form.append("files", entry.file);
      try {
        const res = await fetch("/api/documents", { method: "POST", body: form });
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(data.error ?? "Upload failed.");
        setItems((previous) =>
          previous.map((item) =>
            item.id === entry.uploadId ? { ...item, status: "done" } : item
          )
        );
      } catch (error) {
        const message = error instanceof Error ? error.message : "Upload failed.";
        setItems((previous) =>
          previous.map((item) =>
            item.id === entry.uploadId ? { ...item, status: "error", message } : item
          )
        );
      }
    }

    setBusy(false);
    router.refresh();
  }

  function dismiss(id: string) {
    setItems((previous) => previous.filter((item) => item.id !== id));
  }

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => inputRef.current?.click()}
        onKeyDown={(event) => {
          if (event.key === "Enter" || event.key === " ") inputRef.current?.click();
        }}
        onDragOver={(event) => {
          event.preventDefault();
          setDragging(true);
        }}
        onDragLeave={() => setDragging(false)}
        onDrop={(event) => {
          event.preventDefault();
          setDragging(false);
          void uploadFiles(event.dataTransfer.files);
        }}
        className={cn(
          "card flex cursor-pointer flex-col items-center justify-center border-dashed px-6 py-8 text-center transition-colors",
          dragging ? "border-brand-400 bg-brand-50/60" : "hover:border-brand-300 hover:bg-slate-50/60"
        )}
      >
        <input
          ref={inputRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(event) => {
            if (event.target.files) void uploadFiles(event.target.files);
            event.target.value = "";
          }}
        />
        <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
          <CloudUpload size={21} strokeWidth={1.8} />
        </span>
        <p className="mt-3 text-[14px] font-medium text-ink-900">
          {dragging ? "Drop files to upload" : "Drag & drop files here"}
        </p>
        <p className="mt-1 text-[12px] text-ink-500">
          PDF, PNG, JPG, WEBP or TIFF · up to 20 MB per file · text and scanned pages supported
        </p>
        <button
          type="button"
          className="btn-secondary mt-4"
          disabled={busy}
          onClick={(event) => {
            event.stopPropagation();
            inputRef.current?.click();
          }}
        >
          {busy ? <Loader2 size={15} className="animate-spin" /> : <FilePlus2 size={15} />}
          {busy ? "Uploading…" : "Browse files"}
        </button>
      </div>

      {items.length > 0 && (
        <ul className="mt-3 space-y-2">
          {items.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full",
                  item.status === "uploading"
                    ? "bg-brand-50 text-brand-600"
                    : item.status === "done"
                      ? "bg-emerald-50 text-emerald-600"
                      : "bg-red-50 text-red-600"
                )}
              >
                {item.status === "uploading" ? (
                  <Loader2 size={13} className="animate-spin" />
                ) : item.status === "done" ? (
                  <Check size={13} />
                ) : (
                  <TriangleAlert size={13} />
                )}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[12.5px] font-medium text-ink-800">{item.name}</p>
                <p className="text-[11px] text-ink-400">
                  {item.status === "uploading"
                    ? "Uploading and queueing for processing…"
                    : item.status === "done"
                      ? "Uploaded — processing started"
                      : (item.message ?? "Upload failed")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="flex h-6 w-6 items-center justify-center rounded-md text-ink-400 hover:bg-slate-100 hover:text-ink-700"
                title="Dismiss"
              >
                <X size={13} />
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
