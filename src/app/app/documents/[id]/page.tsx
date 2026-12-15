import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import {
  ArrowLeft,
  Braces,
  Download,
  ExternalLink,
  FileSpreadsheet,
  Info,
  Loader2,
  TriangleAlert,
} from "lucide-react";
import { prisma } from "@/lib/db";
import { canAccessDocument, getCurrentUser } from "@/lib/auth";
import { logViewOnce } from "@/lib/audit";
import { parseCitations, serializeDoc } from "@/lib/types";
import { cn, formatBytes, formatDate } from "@/lib/utils";
import {
  FileTypeIcon,
  ReviewBadge,
  StatusBadge,
  TypeBadge,
  processingLabel,
} from "@/components/badges";
import { DetailTabs } from "@/components/detail-tabs";
import { DeleteButton } from "@/components/delete-button";
import { RefreshWhileProcessing } from "@/components/refresh-poller";
import { ReprocessButton } from "@/components/reprocess-button";

function progressMessage(doc: {
  stage: string | null;
  pagesProcessed: number | null;
  pagesTotal: number | null;
}) {
  if (doc.stage === "uploading") return "Waiting for the file upload to finish…";
  if (doc.stage === "ocr" && doc.pagesTotal) {
    return `Running OCR on scanned pages — page ${Math.min(
      doc.pagesProcessed ?? 0,
      doc.pagesTotal
    )} of ${doc.pagesTotal}. This page updates automatically.`;
  }
  if (doc.stage === "ocr") return "Running OCR on scanned pages. This page updates automatically.";
  if (doc.stage === "analyzing") {
    return "Text extracted. Running AI analysis, validation and duplicate checks…";
  }
  return "Extracting text and analyzing the document. This page updates automatically.";
}

export default async function DocumentDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  const { id } = await params;

  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      owner: { select: { name: true, email: true } },
      tags: { select: { id: true, name: true } },
      questions: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { name: true } } },
      },
      comments: {
        orderBy: { createdAt: "asc" },
        take: 200,
        include: { user: { select: { name: true } } },
      },
      activities: {
        orderBy: { createdAt: "desc" },
        take: 80,
        include: { user: { select: { name: true } } },
      },
      _count: { select: { questions: true } },
    },
  });

  if (!doc || !canAccessDocument(user, doc)) notFound();
  const readOnly = user.role === "demo";
  if (!readOnly) await logViewOnce(user.id, doc.id);

  let duplicate: { id: string; filename: string } | null = null;
  if (doc.duplicateOfId) {
    const original = await prisma.document.findUnique({
      where: { id: doc.duplicateOfId },
      select: { id: true, filename: true, ownerId: true },
    });
    if (original && canAccessDocument(user, original)) {
      duplicate = { id: original.id, filename: original.filename };
    }
  }

  const detail = serializeDoc(doc);
  const questions = doc.questions.map((question) => ({
    id: question.id,
    question: question.question,
    answer: question.answer,
    provider: question.provider,
    citations: parseCitations(question.citationsJson),
    createdAt: question.createdAt.toISOString(),
    userName: question.user?.name ?? null,
  }));
  const comments = doc.comments.map((comment) => ({
    id: comment.id,
    body: comment.body,
    createdAt: comment.createdAt.toISOString(),
    userName: comment.user.name,
  }));
  const activities = doc.activities.map((activity) => ({
    id: activity.id,
    type: activity.type,
    meta: activity.meta,
    createdAt: activity.createdAt.toISOString(),
    userName: activity.user?.name ?? null,
  }));

  const ready = doc.status === "ready";
  const fileUrl = `/api/documents/${doc.id}/file`;

  return (
    <div>
      <RefreshWhileProcessing status={doc.status} />

      <Link
        href="/app/documents"
        className="mb-4 inline-flex items-center gap-1.5 text-[12.5px] font-medium text-ink-500 transition-colors hover:text-ink-800"
      >
        <ArrowLeft size={14} /> All documents
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 items-start gap-3">
          <FileTypeIcon type={doc.docType} className="h-11 w-11" />
          <div className="min-w-0">
            <h1 className="break-words text-[20px] font-semibold tracking-tight text-ink-900">
              {doc.filename}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <StatusBadge status={doc.status} />
              {ready && <ReviewBadge status={doc.reviewStatus} />}
              <TypeBadge type={doc.docType} />
              <span className="text-[11.5px] text-ink-400">
                {formatBytes(doc.size)}
                {doc.pages ? ` · ${doc.pages} page${doc.pages === 1 ? "" : "s"}` : ""} ·{" "}
                {formatDate(doc.createdAt)}
              </span>
            </div>
            <p className="mt-1 text-[11.5px] text-ink-400">
              Uploaded by {doc.owner?.name ?? "Unknown"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/documents/${doc.id}/export?format=csv`}
            className={cn("btn-secondary", !ready && "pointer-events-none opacity-50")}
            aria-disabled={!ready}
          >
            <FileSpreadsheet size={15} /> CSV
          </a>
          <a
            href={`/api/documents/${doc.id}/export?format=xlsx`}
            className={cn("btn-secondary", !ready && "pointer-events-none opacity-50")}
            aria-disabled={!ready}
          >
            <Download size={15} /> Excel
          </a>
          <a
            href={`/api/documents/${doc.id}/export?format=json`}
            className={cn("btn-secondary", !ready && "pointer-events-none opacity-50")}
            aria-disabled={!ready}
          >
            <Braces size={15} /> JSON
          </a>
          {!readOnly &&
            (doc.status === "failed" ||
              doc.status === "processing" ||
              doc.reviewStatus === "needs_review" ||
              doc.truncated) && (
              <ReprocessButton
                documentId={doc.id}
                variant={doc.status === "failed" ? "primary" : "secondary"}
              />
            )}
          {!readOnly && <DeleteButton documentId={doc.id} />}
        </div>
      </div>

      {doc.status === "processing" && (
        <div className="mt-5 flex items-center gap-2.5 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-[12.5px] text-amber-800">
          <Loader2 size={15} className="animate-spin" />
          <span>{progressMessage(doc)}</span>
          <span className="ml-auto hidden rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-800 sm:inline">
            {processingLabel(doc)}
          </span>
        </div>
      )}
      {doc.status === "failed" && (
        <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-[12.5px] text-red-800">
          <TriangleAlert size={15} className="mt-0.5 shrink-0" />
          <div>
            <p className="font-medium">Processing failed</p>
            <p className="mt-0.5 text-red-700">{doc.error ?? "The document could not be processed."}</p>
          </div>
        </div>
      )}
      {ready && doc.truncated && (
        <div className="mt-5 flex items-start gap-2.5 rounded-lg border border-sky-200 bg-sky-50 px-4 py-3 text-[12.5px] text-sky-900">
          <Info size={15} className="mt-0.5 shrink-0" />
          <p>
            OCR was truncated at {doc.pages ?? "the page limit"} of {doc.pagesTotal ?? "several"} pages
            (OCR_MAX_PAGES). Raise that limit and reprocess, or split the document for full coverage.
          </p>
        </div>
      )}

      <div className="mt-6 grid gap-5 lg:grid-cols-[minmax(0,1.02fr)_minmax(0,1fr)]">
        <div className="card h-fit overflow-hidden lg:sticky lg:top-6">
          <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
            <span className="text-[12px] font-medium text-ink-600">Preview</span>
            <a
              href={fileUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11.5px] font-medium text-brand-600 hover:text-brand-700"
            >
              Open original <ExternalLink size={12} />
            </a>
          </div>

          {doc.mimeType === "application/pdf" && (
            <iframe
              src={fileUrl}
              title={doc.filename}
              className="h-[560px] w-full bg-white lg:h-[700px]"
            />
          )}

          {doc.mimeType.startsWith("image/") && (
            <div className="flex max-h-[700px] items-center justify-center bg-slate-100/70 p-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={fileUrl}
                alt={doc.filename}
                className="max-h-[680px] w-auto rounded-md border border-slate-200 object-contain"
              />
            </div>
          )}

          {!doc.mimeType.startsWith("image/") && doc.mimeType !== "application/pdf" && (
            <div className="flex h-[420px] flex-col items-center justify-center px-6 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-50 text-red-600">
                <TriangleAlert size={22} />
              </span>
              <p className="mt-4 text-[14px] font-medium text-ink-900">Preview unavailable</p>
              <p className="mt-1 max-w-xs text-[12.5px] text-ink-500">
                This file type cannot be previewed here.
              </p>
            </div>
          )}
        </div>

        <DetailTabs
          doc={detail}
          questions={questions}
          activities={activities}
          comments={comments}
          duplicate={duplicate}
          readOnly={readOnly}
        />
      </div>
    </div>
  );
}
