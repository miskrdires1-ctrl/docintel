import {
  CircleCheck,
  Download,
  Eye,
  MessageSquareText,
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
        return parts.join(" · ");
      }
      case "asked":
        return typeof meta.question === "string" ? `“${meta.question}”` : null;
      case "exported":
        return typeof meta.format === "string" ? meta.format.toUpperCase() : null;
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
