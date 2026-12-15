"use client";

import { useRef, useState } from "react";
import Link from "next/link";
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

const MAX_BYTES = 50 * 1024 * 1024;
const MAX_FILES = 20;

interface UploadItem {
  id: string;
  name: string;
  status: "uploading" | "done" | "error";
  progress: number;
  message?: string;
  documentId?: string;
}

function xhrRequest(
  method: string,
  url: string,
  body: XMLHttpRequestBodyInit | null,
  headers: Record<string, string>,
  onProgress: (percent: number) => void
): Promise<{ status: number; text: string }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open(method, url);
    for (const [key, value] of Object.entries(headers)) xhr.setRequestHeader(key, value);
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress(Math.round((event.loaded / event.total) * 100));
    };
    xhr.onload = () => resolve({ status: xhr.status, text: xhr.responseText });
    xhr.onerror = () => reject(new Error("Network error while uploading."));
    xhr.onabort = () => reject(new Error("Upload cancelled."));
    xhr.send(body);
  });
}

function parseJsonSafe(text: string): Record<string, unknown> {
  try {
    return JSON.parse(text) as Record<string, unknown>;
  } catch {
    return {};
  }
}

export function Uploader({ direct = false }: { direct?: boolean }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const [items, setItems] = useState<UploadItem[]>([]);
  const [busy, setBusy] = useState(false);

  function patch(id: string, changes: Partial<UploadItem>) {
    setItems((previous) => previous.map((item) => (item.id === id ? { ...item, ...changes } : item)));
  }

  async function uploadOne(file: File, uploadId: string) {
    if (file.size > MAX_BYTES) {
      throw new Error("File exceeds the 50 MB limit.");
    }

    if (direct) {
      const presignRes = await fetch("/api/uploads/presign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ filename: file.name, size: file.size }),
      });
      const presign = parseJsonSafe(await presignRes.text()) as {
        direct?: boolean;
        documentId?: string;
        uploadUrl?: string;
        headers?: Record<string, string>;
        error?: string;
      };
      if (!presignRes.ok) throw new Error(presign.error ?? "Could not start the upload.");
      if (presign.direct && presign.uploadUrl && presign.documentId) {
        const put = await xhrRequest(
          "PUT",
          presign.uploadUrl,
          file,
          presign.headers ?? {},
          (percent) => patch(uploadId, { progress: Math.round(percent * 0.85) })
        );
        if (put.status < 200 || put.status >= 300) {
          throw new Error("Direct upload to storage failed. Try again.");
        }
        patch(uploadId, { progress: 90, message: "Verifying file…" });
        const completeRes = await fetch("/api/uploads/complete", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ documentId: presign.documentId }),
        });
        const complete = parseJsonSafe(await completeRes.text()) as { error?: string };
        if (!completeRes.ok) throw new Error(complete.error ?? "Could not verify the uploaded file.");
        return presign.documentId;
      }
    }

    const form = new FormData();
    form.append("files", file);
    const res = await xhrRequest("POST", "/api/documents", form, {}, (percent) =>
      patch(uploadId, { progress: Math.round(percent * 0.95) })
    );
    const data = parseJsonSafe(res.text) as {
      error?: string;
      documents?: Array<{ id: string }>;
      errors?: string[];
    };
    if (res.status < 200 || res.status >= 300) {
      throw new Error(data.error ?? data.errors?.[0] ?? "Upload failed.");
    }
    return data.documents?.[0]?.id;
  }

  async function uploadFiles(fileList: FileList | File[]) {
    const all = Array.from(fileList);
    if (!all.length || busy) return;
    if (all.length > MAX_FILES) {
      window.alert(`Uploading the first ${MAX_FILES} of ${all.length} files. Drop the rest afterwards.`);
    }
    const files = all.slice(0, MAX_FILES);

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
        progress: 0,
      })),
    ]);

    for (const entry of queued) {
      try {
        const documentId = await uploadOne(entry.file, entry.uploadId);
        patch(entry.uploadId, { status: "done", progress: 100, documentId });
      } catch (error) {
        const message = error instanceof Error ? error.message : "Upload failed.";
        patch(entry.uploadId, { status: "error", message });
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
          PDF, PNG, JPG, WEBP or TIFF · up to 50 MB per file, 20 files at a time ·{" "}
          {direct ? "uploads go directly to R2 storage" : "multipart upload"}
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
              className="rounded-lg border border-slate-200 bg-white px-3 py-2"
            >
              <div className="flex items-center gap-3">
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
                      ? item.message ?? `Uploading… ${item.progress}%`
                      : item.status === "done"
                        ? "Uploaded — processing started in the background"
                        : (item.message ?? "Upload failed")}
                  </p>
                </div>
                {item.status === "done" && item.documentId && (
                  <Link
                    href={`/app/documents/${item.documentId}`}
                    className="text-[11.5px] font-medium text-brand-600 hover:text-brand-700"
                  >
                    View
                  </Link>
                )}
                <button
                  type="button"
                  onClick={() => dismiss(item.id)}
                  className="flex h-6 w-6 items-center justify-center rounded-md text-ink-400 hover:bg-slate-100 hover:text-ink-700"
                  title="Dismiss"
                >
                  <X size={13} />
                </button>
              </div>
              {item.status === "uploading" && (
                <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-brand-500 transition-[width] duration-200"
                    style={{ width: `${Math.max(4, item.progress)}%` }}
                  />
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
