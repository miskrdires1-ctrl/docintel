import {
  BarChart3,
  File,
  FileSpreadsheet,
  FileText,
  Loader2,
  Receipt,
  ScrollText,
} from "lucide-react";

const TYPE_STYLES: Record<string, string> = {
  invoice: "bg-brand-50 text-brand-700 ring-brand-600/15",
  contract: "bg-violet-50 text-violet-700 ring-violet-600/15",
  receipt: "bg-emerald-50 text-emerald-700 ring-emerald-600/15",
  statement: "bg-sky-50 text-sky-700 ring-sky-600/15",
  report: "bg-amber-50 text-amber-700 ring-amber-600/15",
  other: "bg-slate-100 text-slate-600 ring-slate-500/15",
};

const TYPE_ICONS: Record<string, React.ElementType> = {
  invoice: FileText,
  contract: ScrollText,
  receipt: Receipt,
  statement: FileSpreadsheet,
  report: BarChart3,
  other: File,
};

export function TypeBadge({ type }: { type: string | null | undefined }) {
  const key = type && TYPE_STYLES[type] ? type : "other";
  return (
    <span className={`chip ring-1 ring-inset ${TYPE_STYLES[key]}`}>
      {key === "other" ? "Unclassified" : key.charAt(0).toUpperCase() + key.slice(1)}
    </span>
  );
}

export function StatusBadge({ status }: { status: string }) {
  if (status === "ready") {
    return (
      <span className="chip bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Ready
      </span>
    );
  }
  if (status === "processing") {
    return (
      <span className="chip bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15">
        <Loader2 className="h-3 w-3 animate-spin" />
        Processing
      </span>
    );
  }
  return (
    <span className="chip bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/15">
      <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
      Failed
    </span>
  );
}

export function ReviewBadge({ status }: { status: string | null | undefined }) {
  if (status === "needs_review") {
    return (
      <span className="chip bg-amber-50 text-amber-700 ring-1 ring-inset ring-amber-600/15">
        <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
        Needs review
      </span>
    );
  }
  if (status === "rejected") {
    return (
      <span className="chip bg-red-50 text-red-700 ring-1 ring-inset ring-red-600/15">
        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
        Rejected
      </span>
    );
  }
  if (status === "approved") {
    return (
      <span className="chip bg-emerald-50 text-emerald-700 ring-1 ring-inset ring-emerald-600/15">
        <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
        Approved
      </span>
    );
  }
  return null;
}

export function processingLabel(doc: {
  stage: string | null;
  pagesProcessed: number | null;
  pagesTotal: number | null;
}) {
  if (doc.stage === "ocr" && doc.pagesTotal) {
    return `OCR ${Math.min(doc.pagesProcessed ?? 0, doc.pagesTotal)}/${doc.pagesTotal}`;
  }
  if (doc.stage === "analyzing") return "Analyzing";
  if (doc.stage === "extracting") return "Extracting text";
  if (doc.stage === "uploading") return "Uploading";
  return "Queued";
}

export function FileTypeIcon({
  type,
  className = "h-9 w-9",
}: {
  type: string | null | undefined;
  className?: string;
}) {
  const key = type && TYPE_ICONS[type] ? type : "other";
  const Icon = TYPE_ICONS[key];
  const color =
    key === "invoice"
      ? "bg-brand-50 text-brand-600"
      : key === "contract"
        ? "bg-violet-50 text-violet-600"
        : key === "receipt"
          ? "bg-emerald-50 text-emerald-600"
          : key === "statement"
            ? "bg-sky-50 text-sky-600"
            : key === "report"
              ? "bg-amber-50 text-amber-600"
              : "bg-slate-100 text-slate-500";
  return (
    <span className={`flex shrink-0 items-center justify-center rounded-lg ${color} ${className}`}>
      <Icon size={18} strokeWidth={1.8} />
    </span>
  );
}
