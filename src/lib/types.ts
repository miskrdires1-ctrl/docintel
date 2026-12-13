import type { Document } from "@prisma/client";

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
}

export interface DocDetail extends DocListItem {
  text: string;
  error: string | null;
  ownerId: string;
  ownerEmail?: string | null;
}

export interface QuestionItem {
  id: string;
  question: string;
  answer: string;
  provider: string;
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

export function parseFields(json: string | null | undefined): Record<string, string> {
  if (!json) return {};
  try {
    const parsed = JSON.parse(json);
    if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
      const entries = Object.entries(parsed).filter(
        ([, value]) => typeof value === "string" && value.trim().length > 0
      );
      return Object.fromEntries(entries) as Record<string, string>;
    }
  } catch {
    // ignore malformed JSON
  }
  return {};
}

type DocWithOwner = Document & {
  owner?: { name?: string | null; email?: string | null } | null;
  _count?: { questions: number };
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
  };
}

export function toListItem(doc: DocDetail): DocListItem {
  const { text: _text, error: _error, ownerEmail: _ownerEmail, ...rest } = doc;
  return rest;
}
