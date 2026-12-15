import type { Document } from "@prisma/client";

export interface FieldMeta {
  confidence: number;
  source: "regex" | "llm" | "user";
  verified: boolean;
}

export interface LineItem {
  description: string;
  quantity: number | null;
  unitPrice: number | null;
  amount: number | null;
}

export interface DocIssue {
  code: string;
  message: string;
  severity: "error" | "warning";
}

export interface Citation {
  page: number;
  snippet: string;
}

export interface DocTag {
  id: string;
  name: string;
}

export interface DocListItem {
  id: string;
  filename: string;
  mimeType: string;
  size: number;
  status: string;
  docType: string | null;
  summary: string | null;
  fields: Record<string, string>;
  pages: number | null;
  createdAt: string;
  updatedAt: string;
  ownerName?: string | null;
  questionCount?: number;
  reviewStatus: string;
  issues: DocIssue[];
  tags: DocTag[];
  stage: string | null;
  pagesTotal: number | null;
  pagesProcessed: number | null;
  truncated: boolean;
  duplicateOfId: string | null;
}

export interface DocDetail extends DocListItem {
  text: string;
  error: string | null;
  ownerId: string;
  ownerEmail?: string | null;
  fieldsMeta: Record<string, FieldMeta>;
  lineItems: LineItem[];
  duplicateOf?: { id: string; filename: string } | null;
}

export interface QuestionItem {
  id: string;
  question: string;
  answer: string;
  provider: string;
  citations: Citation[];
  createdAt: string;
  userName: string | null;
}

export interface ActivityItem {
  id: string;
  type: string;
  meta: string | null;
  createdAt: string;
  userName: string | null;
}

export interface SearchResult {
  id: string;
  filename: string;
  docType: string | null;
  summary: string | null;
  createdAt: string;
  score: number;
  snippet: string;
}

export function parseJson<T>(json: string | null | undefined, fallback: T): T {
  if (!json) return fallback;
  try {
    return JSON.parse(json) as T;
  } catch {
    return fallback;
  }
}

export function parseFields(json: string | null | undefined): Record<string, string> {
  const parsed = parseJson<Record<string, unknown> | null>(json, null);
  if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
    const entries = Object.entries(parsed).filter(
      ([, value]) => typeof value === "string" && value.trim().length > 0
    );
    return Object.fromEntries(entries) as Record<string, string>;
  }
  return {};
}

export function parseFieldsMeta(json: string | null | undefined): Record<string, FieldMeta> {
  const parsed = parseJson<Record<string, unknown> | null>(json, null);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
  const out: Record<string, FieldMeta> = {};
  for (const [key, value] of Object.entries(parsed)) {
    if (!value || typeof value !== "object") continue;
    const raw = value as Partial<FieldMeta>;
    out[key] = {
      confidence:
        typeof raw.confidence === "number" && Number.isFinite(raw.confidence)
          ? Math.min(1, Math.max(0, raw.confidence))
          : 0.8,
      source: raw.source === "llm" || raw.source === "user" ? raw.source : "regex",
      verified: Boolean(raw.verified),
    };
  }
  return out;
}

export function parseLineItems(json: string | null | undefined): LineItem[] {
  const parsed = parseJson<unknown>(json, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      description: typeof item.description === "string" ? item.description : "",
      quantity: typeof item.quantity === "number" ? item.quantity : null,
      unitPrice: typeof item.unitPrice === "number" ? item.unitPrice : null,
      amount: typeof item.amount === "number" ? item.amount : null,
    }))
    .filter((item) => item.description.length > 0);
}

export function parseIssues(json: string | null | undefined): DocIssue[] {
  const parsed = parseJson<unknown>(json, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      code: typeof item.code === "string" ? item.code : "issue",
      message: typeof item.message === "string" ? item.message : "",
      severity: item.severity === "error" ? ("error" as const) : ("warning" as const),
    }))
    .filter((item) => item.message.length > 0);
}

export function parseCitations(json: string | null | undefined): Citation[] {
  const parsed = parseJson<unknown>(json, []);
  if (!Array.isArray(parsed)) return [];
  return parsed
    .filter((item): item is Record<string, unknown> => Boolean(item) && typeof item === "object")
    .map((item) => ({
      page: typeof item.page === "number" ? item.page : 1,
      snippet: typeof item.snippet === "string" ? item.snippet : "",
    }));
}

type DocWithOwner = Document & {
  owner?: { name?: string | null; email?: string | null } | null;
  _count?: { questions: number };
  tags?: Array<{ id: string; name: string }>;
};

export function serializeDoc(doc: DocWithOwner): DocDetail {
  return {
    id: doc.id,
    filename: doc.filename,
    mimeType: doc.mimeType,
    size: doc.size,
    status: doc.status,
    docType: doc.docType,
    summary: doc.summary,
    fields: parseFields(doc.fieldsJson),
    pages: doc.pages,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
    ownerName: doc.owner?.name ?? null,
    ownerEmail: doc.owner?.email ?? null,
    ownerId: doc.ownerId,
    questionCount: doc._count?.questions,
    text: doc.text,
    error: doc.error,
    reviewStatus: doc.reviewStatus,
    issues: parseIssues(doc.issuesJson),
    tags: (doc.tags ?? []).map((tag) => ({ id: tag.id, name: tag.name })),
    stage: doc.stage,
    pagesTotal: doc.pagesTotal,
    pagesProcessed: doc.pagesProcessed,
    truncated: doc.truncated,
    duplicateOfId: doc.duplicateOfId,
    fieldsMeta: parseFieldsMeta(doc.fieldsMetaJson),
    lineItems: parseLineItems(doc.lineItemsJson),
  };
}

export function toListItem(doc: DocDetail): DocListItem {
  const {
    text: _text,
    error: _error,
    ownerEmail: _ownerEmail,
    fieldsMeta: _fieldsMeta,
    lineItems: _lineItems,
    duplicateOf: _duplicateOf,
    ...rest
  } = doc;
  return rest;
}
