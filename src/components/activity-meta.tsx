import {
  CircleCheck,
  Download,
  Eye,
  History,
  MessageSquarePlus,
  MessageSquareText,
  Pencil,
  RefreshCw,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  UploadCloud,
} from "lucide-react";

export const ACTIVITY_META: Record<
  string,
  { label: string; tint: string; Icon: React.ElementType }
> = {
  uploaded: { label: "Uploaded", tint: "bg-brand-50 text-brand-600", Icon: UploadCloud },
  processed: {
    label: "Processing complete",
    tint: "bg-emerald-50 text-emerald-600",
    Icon: CircleCheck,
  },
  failed: { label: "Processing failed", tint: "bg-red-50 text-red-600", Icon: TriangleAlert },
  viewed: { label: "Viewed", tint: "bg-slate-100 text-slate-500", Icon: Eye },
  asked: {
    label: "Question asked",
    tint: "bg-violet-50 text-violet-600",
    Icon: MessageSquareText,
  },
  exported: { label: "Exported data", tint: "bg-sky-50 text-sky-600", Icon: Download },
  deleted: { label: "Deleted", tint: "bg-slate-100 text-slate-500", Icon: Trash2 },
  edited: { label: "Fields corrected", tint: "bg-amber-50 text-amber-600", Icon: Pencil },
  reviewed: { label: "Review decision", tint: "bg-teal-50 text-teal-600", Icon: ShieldCheck },
  reprocessed: { label: "Reprocessing requested", tint: "bg-sky-50 text-sky-600", Icon: RefreshCw },
  commented: { label: "Commented", tint: "bg-violet-50 text-violet-600", Icon: MessageSquarePlus },
};

export function describeActivity(type: string, metaRaw: string | null): string | null {
  if (!metaRaw) return null;
  try {
    const meta = JSON.parse(metaRaw) as Record<string, unknown>;
    switch (type) {
      case "processed": {
        const parts: string[] = [];
        parts.push(meta.method === "ocr" ? "OCR" : "Text layer");
        parts.push(meta.provider === "openai" ? "LLM analysis" : "Mock AI analysis");
        if (meta.pages) {
          parts.push(`${Number(meta.pages)} page${Number(meta.pages) === 1 ? "" : "s"}`);
        }
        if (meta.issues && Number(meta.issues) > 0) {
          parts.push(`${Number(meta.issues)} issue${Number(meta.issues) === 1 ? "" : "s"} flagged`);
        }
        return parts.join(" · ");
      }
      case "asked":
        return typeof meta.question === "string" ? `“${meta.question}”` : null;
      case "exported":
        return typeof meta.format === "string"
          ? `${meta.format.toUpperCase()}${meta.bulk ? " · bulk export" : ""}`
          : null;
      case "edited":
        return Array.isArray(meta.fields) ? `Changed: ${meta.fields.join(", ")}` : null;
      case "reviewed":
        return typeof meta.to === "string"
          ? `Marked ${String(meta.to).replace("_", " ")}`
          : null;
      case "commented":
        return typeof meta.preview === "string" ? `“${meta.preview}”` : null;
      case "reprocessed":
        return "Processing restarted";
      case "failed":
      case "uploaded":
      case "deleted":
        return typeof meta.error === "string"
          ? meta.error
          : typeof meta.filename === "string"
            ? meta.filename
            : null;
      default:
        return null;
    }
  } catch {
    return null;
  }
}

export const ACTIVITY_FALLBACK = {
  label: "Activity",
  tint: "bg-slate-100 text-slate-500",
  Icon: History,
};
