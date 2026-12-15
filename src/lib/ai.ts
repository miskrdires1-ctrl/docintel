import { z } from "zod";
import { DOC_TYPES, FIELD_LABELS, type DocType } from "./constants";
import {
  buildMockSummary,
  classifyDocument,
  extractFields,
  extractLineItems,
  mockAnswer,
  tokenize,
} from "./extract";
import { computeReviewStatus, parseMoney, validateDocument } from "./validation";
import { truncate } from "./utils";
import type { Citation, DocIssue, FieldMeta, LineItem } from "./types";

export interface TemplateField {
  name: string;
  label?: string;
  required?: boolean;
}

export type TemplateMap = Record<string, TemplateField[]>;

export interface AnalysisResult {
  summary: string;
  docType: DocType;
  fields: Record<string, string>;
  fieldMeta: Record<string, FieldMeta>;
  lineItems: LineItem[];
  issues: DocIssue[];
  reviewStatus: "approved" | "needs_review";
  provider: string;
}

interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export function aiConfigured() {
  return Boolean(process.env.AI_API_KEY);
}

function baseUrl() {
  return (process.env.AI_BASE_URL || "https://api.openai.com/v1").replace(/\/+$/, "");
}

function modelName() {
  return process.env.AI_MODEL || "gpt-4o-mini";
}

async function chat(messages: ChatMessage[], jsonMode = false) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 45000);
  try {
    const res = await fetch(`${baseUrl()}/chat/completions`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${process.env.AI_API_KEY}`,
      },
      body: JSON.stringify({
        model: modelName(),
        temperature: 0.2,
        messages,
        ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
      }),
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`LLM request failed with status ${res.status}`);
    const data = (await res.json()) as {
      choices?: Array<{ message?: { content?: string } }>;
    };
    return data.choices?.[0]?.message?.content ?? "";
  } finally {
    clearTimeout(timer);
  }
}

function parseJson(raw: string): unknown {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "");
  return JSON.parse(cleaned);
}

const REGEX_CONFIDENCE: Record<string, number> = {
  email: 0.95,
  phone: 0.9,
  address: 0.8,
  invoiceNumber: 0.88,
  dueDate: 0.88,
  date: 0.8,
  subtotal: 0.85,
  tax: 0.85,
  total: 0.85,
  currency: 0.9,
  paymentTerms: 0.85,
  customer: 0.75,
  vendor: 0.65,
  documentTitle: 0.8,
  partyA: 0.8,
  partyB: 0.8,
  effectiveDate: 0.85,
  term: 0.85,
  fee: 0.8,
};

function regexMeta(fields: Record<string, string>): Record<string, FieldMeta> {
  const meta: Record<string, FieldMeta> = {};
  for (const key of Object.keys(fields)) {
    meta[key] = {
      confidence: REGEX_CONFIDENCE[key] ?? 0.7,
      source: "regex",
      verified: false,
    };
  }
  return meta;
}

function clamp01(value: number) {
  if (!Number.isFinite(value)) return 0.85;
  return Math.min(1, Math.max(0, value));
}

function toCamelKey(raw: string) {
  const trimmed = raw.trim().slice(0, 48);
  const camel = trimmed
    .replace(/[\s_-]+([A-Za-z0-9])/g, (_match, char: string) => char.toUpperCase())
    .replace(/^[A-Z]/, (char) => char.toLowerCase());
  return /^[A-Za-z][A-Za-z0-9]*$/.test(camel) ? camel : "";
}

function finalizeAnalysis(params: {
  docType: DocType;
  summary: string;
  fields: Record<string, string>;
  fieldMeta: Record<string, FieldMeta>;
  lineItems: LineItem[];
  templates?: TemplateMap;
  provider: string;
}): AnalysisResult {
  const { docType, templates } = params;
  const fields = { ...params.fields };
  if (fields.partyA && fields.partyB) delete fields.vendor;
  if (docType !== "contract") delete fields.fee;
  const lineItems = docType === "contract" ? [] : params.lineItems.slice(0, 60);

  const fieldMeta: Record<string, FieldMeta> = {};
  for (const key of Object.keys(fields)) {
    fieldMeta[key] = params.fieldMeta[key] ?? { confidence: 0.75, source: "regex", verified: false };
  }

  const extraIssues: DocIssue[] = [];
  for (const tpl of templates?.[docType] ?? []) {
    if (tpl.required && !fields[tpl.name]) {
      extraIssues.push({
        code: "missing_field",
        severity: "error",
        message: `Required template field "${tpl.label ?? FIELD_LABELS[tpl.name] ?? tpl.name}" was not found.`,
      });
    }
  }

  const issues = validateDocument({ docType, fields, fieldMeta, lineItems, extraIssues });
  return {
    docType,
    summary: params.summary,
    fields,
    fieldMeta,
    lineItems,
    issues,
    reviewStatus: computeReviewStatus(issues),
    provider: params.provider,
  };
}

export function buildSummaryForFields(
  docType: DocType,
  fields: Record<string, string>,
  text: string
) {
  const cleaned = { ...fields };
  if (cleaned.partyA && cleaned.partyB) delete cleaned.vendor;
  if (docType !== "contract") delete cleaned.fee;
  return buildMockSummary(docType, cleaned, text);
}

function buildMockResult(
  text: string,
  filename: string,
  templates?: TemplateMap
): AnalysisResult {
  const fields = extractFields(text);
  const docType = classifyDocument(text, filename);
  const cleaned = { ...fields };
  if (cleaned.partyA && cleaned.partyB) delete cleaned.vendor;
  if (docType !== "contract") delete cleaned.fee;
  return finalizeAnalysis({
    docType,
    summary: buildMockSummary(docType, cleaned, text),
    fields,
    fieldMeta: regexMeta(fields),
    lineItems: extractLineItems(text),
    templates,
    provider: "mock",
  });
}

const llmScalar = z
  .union([z.string(), z.number(), z.boolean(), z.null()])
  .transform((value) => (value == null ? "" : String(value)));

const llmSchema = z.object({
  docType: z.string().default("other"),
  summary: z.string().default(""),
  fields: z.record(z.string(), llmScalar).optional().default({}),
  lineItems: z
    .array(
      z.object({
        description: z.string().default(""),
        quantity: z.union([z.number(), z.string(), z.null()]).optional(),
        unitPrice: z.union([z.number(), z.string(), z.null()]).optional(),
        amount: z.union([z.number(), z.string(), z.null()]).optional(),
      })
    )
    .optional()
    .default([]),
  fieldConfidence: z.record(z.string(), z.union([z.number(), z.string()])).optional().default({}),
});

export async function analyzeDocument(
  text: string,
  filename: string,
  templates?: TemplateMap
): Promise<AnalysisResult> {
  const fallback = buildMockResult(text, filename, templates);
  if (!aiConfigured()) return fallback;

  const regexFields = extractFields(text);
  const regexType = classifyDocument(text, filename);
  const template = templates?.[regexType];
  const templateHint = template?.length
    ? ` Template fields for this document type (extract each when present): ${template
        .map((field) => `${field.name}${field.required ? " (required)" : ""}`)
        .join(", ")}.`
    : "";

  try {
    const raw = await chat(
      [
        {
          role: "system",
          content:
            "You are a document analyst. Given document text, respond with strict JSON and nothing else: " +
            '{"docType": one of "invoice" | "contract" | "receipt" | "statement" | "report" | "other", ' +
            '"summary": "2-3 sentence summary of what the document is and its key facts", ' +
            '"fields": {"key": "value"}, ' +
            '"lineItems": [{"description": "...", "quantity": number, "unitPrice": number, "amount": number}], ' +
            '"fieldConfidence": {"key": number between 0 and 1}}. ' +
            "Include fields only when the value appears in the text. Suggested keys: invoiceNumber, date, dueDate, subtotal, tax, total, currency, vendor, customer, parties, effectiveDate, term, paymentTerms, email, phone, address. " +
            "Use plain numbers (no currency symbols) for line item quantity, unitPrice and amount. Keep field values short." +
            templateHint,
        },
        { role: "user", content: `Filename: ${filename}\n\nDocument text:\n${text.slice(0, 14000)}` },
      ],
      true
    );

    const parsed = llmSchema.safeParse(parseJson(raw));
    if (!parsed.success) throw new Error("LLM output failed schema validation");
    const data = parsed.data;

    const candidateType = data.docType.toLowerCase().trim();
    const llmType = (DOC_TYPES as readonly string[]).includes(candidateType)
      ? (candidateType as DocType)
      : regexType;

    const confidenceByKey = new Map<string, number>();
    for (const [key, value] of Object.entries(data.fieldConfidence ?? {})) {
      const num = typeof value === "number" ? value : Number(value);
      confidenceByKey.set(toCamelKey(key) || key, clamp01(num));
      confidenceByKey.set(key, clamp01(num));
    }

    const llmFields: Record<string, string> = {};
    const llmMeta: Record<string, FieldMeta> = {};
    for (const [rawKey, rawValue] of Object.entries(data.fields ?? {})) {
      if (Object.keys(llmFields).length >= 40) break;
      const key = toCamelKey(rawKey);
      const value = rawValue.trim().slice(0, 600);
      if (!key || !value) continue;
      llmFields[key] = value;
      llmMeta[key] = {
        confidence: confidenceByKey.get(key) ?? 0.85,
        source: "llm",
        verified: false,
      };
    }

    const mergedFields = { ...regexFields, ...llmFields };
    const mergedMeta = { ...regexMeta(regexFields), ...llmMeta };
    const summaryFields = { ...mergedFields };
    if (summaryFields.partyA && summaryFields.partyB) delete summaryFields.vendor;
    if (llmType !== "contract") delete summaryFields.fee;

    const summary =
      data.summary.trim().length > 20
        ? data.summary.trim().slice(0, 900)
        : llmType === regexType
          ? fallback.summary
          : buildMockSummary(llmType, summaryFields, text);

    const llmItems: LineItem[] = data.lineItems
      .map((item) => ({
        description: item.description.replace(/\s+/g, " ").trim().slice(0, 160),
        quantity: parseMoney(item.quantity ?? null),
        unitPrice: parseMoney(item.unitPrice ?? null),
        amount: parseMoney(item.amount ?? null),
      }))
      .filter((item) => item.description.length > 0 && item.amount != null)
      .slice(0, 60);
    const lineItems = llmItems.length ? llmItems : fallback.lineItems;

    return finalizeAnalysis({
      docType: llmType,
      summary,
      fields: mergedFields,
      fieldMeta: mergedMeta,
      lineItems,
      templates,
      provider: "openai",
    });
  } catch {
    return fallback;
  }
}

interface Chunk {
  page: number;
  text: string;
}

function splitLongText(source: string, page: number, out: Chunk[]) {
  const maxLength = 1200;
  const paragraphs = source
    .split(/\n{2,}/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
  let buffer = "";
  const flush = () => {
    if (buffer.trim()) out.push({ page, text: buffer.trim() });
    buffer = "";
  };
  for (const paragraph of paragraphs) {
    if (paragraph.length > maxLength) {
      flush();
      for (let i = 0; i < paragraph.length; i += maxLength) {
        out.push({ page, text: paragraph.slice(i, i + maxLength) });
      }
      continue;
    }
    if (buffer && buffer.length + paragraph.length > maxLength) flush();
    buffer += (buffer ? "\n\n" : "") + paragraph;
  }
  flush();
}

function buildChunks(text: string, pages: number | null): Chunk[] {
  const total = Math.max(1, pages ?? 1);
  const out: Chunk[] = [];
  if (text.includes("\f")) {
    text.split("\f").forEach((pageText, index) => splitLongText(pageText, index + 1, out));
  } else if (total > 1) {
    // Text-layer PDFs are merged into one string, so page boundaries are estimated from
    // each paragraph's character offset.
    const length = Math.max(1, text.length);
    const buckets: string[][] = Array.from({ length: total }, () => []);
    let cursor = 0;
    for (const paragraph of text.split(/\n{2,}/)) {
      const trimmed = paragraph.trim();
      if (!trimmed) continue;
      let start = text.indexOf(trimmed, cursor);
      if (start < 0) start = cursor;
      cursor = start + trimmed.length;
      const page = Math.min(total, Math.floor((start / length) * total) + 1);
      buckets[page - 1].push(trimmed);
    }
    buckets.forEach((paragraphs, index) => splitLongText(paragraphs.join("\n\n"), index + 1, out));
  } else {
    splitLongText(text, 1, out);
  }
  return out.filter((chunk) => chunk.text.length > 0);
}

function pageAt(text: string, index: number, pages: number | null) {
  if (text.includes("\f")) {
    return text.slice(0, Math.max(0, index)).split("\f").length;
  }
  const total = Math.max(1, pages ?? 1);
  if (total <= 1 || !text.length) return 1;
  return Math.min(total, Math.max(1, Math.floor((index / text.length) * total) + 1));
}

function retrieveChunks(question: string, chunks: Chunk[], limit: number): Chunk[] {
  const tokens = tokenize(question);
  const q = question.toLowerCase();
  return chunks
    .map((chunk) => {
      const lower = chunk.text.toLowerCase();
      let score = 0;
      for (const token of tokens) {
        const occurrences = lower.split(token).length - 1;
        if (occurrences > 0) score += 1 + Math.min(2, (occurrences - 1) * 0.25);
      }
      if (/(total|amount|cost|price|how much)/.test(q) && /(total|amount|due|subtotal)/.test(lower)) {
        score += 1.5;
      }
      if (
        /\bdate\b|\bwhen\b/.test(q) &&
        /(date|20\d{2}|january|february|march|april|may|june|july|august|september|october|november|december)/.test(
          lower
        )
      ) {
        score += 0.5;
      }
      return { page: chunk.page, text: chunk.text, score };
    })
    .filter((chunk) => chunk.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ page, text }) => ({ page, text }));
}

function mockCitations(
  answer: string,
  fields: Record<string, string>,
  text: string,
  pages: number | null,
  retrieved: Chunk[]
): Citation[] {
  const citations: Citation[] = [];
  const add = (needle: string) => {
    if (citations.length >= 3) return;
    const cleaned = needle.replace(/[“”"]/g, "").trim();
    if (cleaned.length < 2) return;
    const index = text.toLowerCase().indexOf(cleaned.toLowerCase());
    if (index < 0) return;
    const page = pageAt(text, index, pages);
    if (citations.some((citation) => citation.page === page)) return;
    const start = Math.max(0, index - 60);
    const end = Math.min(text.length, index + cleaned.length + 120);
    const snippet = `${start > 0 ? "…" : ""}${text
      .slice(start, end)
      .replace(/\s+/g, " ")
      .trim()}${end < text.length ? "…" : ""}`;
    citations.push({ page, snippet: truncate(snippet, 240) });
  };

  const quoted = /“([\s\S]+)”/.exec(answer);
  if (quoted) {
    for (const part of quoted[1].split(/(?<=[.!?])\s+/)) add(part.slice(0, 140));
  } else {
    const values = Object.values(fields)
      .filter((value) => value.length >= 2 && answer.includes(value))
      .sort((a, b) => b.length - a.length);
    for (const value of values) add(value);
  }

  if (!citations.length && retrieved.length) {
    citations.push({
      page: retrieved[0].page,
      snippet: truncate(retrieved[0].text.replace(/\s+/g, " "), 240),
    });
  }
  return citations;
}

export async function answerQuestion(
  question: string,
  text: string,
  fields: Record<string, string>,
  pages: number | null = null
): Promise<{ answer: string; provider: string; citations: Citation[] }> {
  const chunks = buildChunks(text, pages);
  const retrieved = retrieveChunks(question, chunks, 4);

  if (!aiConfigured()) {
    const answer = mockAnswer(question, text, fields);
    return { answer, provider: "mock", citations: mockCitations(answer, fields, text, pages, retrieved) };
  }

  try {
    const excerpts = retrieved.length
      ? retrieved.map((chunk) => `[Page ${chunk.page}]\n${chunk.text}`).join("\n\n")
      : `[Page 1]\n${text.slice(0, 9000)}`;
    const raw = await chat([
      {
        role: "system",
        content:
          "You answer questions about a single document. Use only facts contained in the provided excerpts. " +
          "Each excerpt is preceded by its page number as [Page N]. Be concise: 1-3 sentences, plain text, no markdown. " +
          "Cite the page you relied on inline as [Page N] at the end of the relevant sentence. " +
          "If the answer is not in the excerpts, say you could not find it.",
      },
      {
        role: "user",
        content: `Extracted fields (may help):\n${JSON.stringify(fields)}\n\nExcerpts:\n${excerpts}\n\nQuestion: ${question}`,
      },
    ]);
    const answer = raw.trim().slice(0, 1500);
    if (!answer) throw new Error("Empty LLM response");

    const source = retrieved.length ? retrieved : [{ page: 1, text: text.slice(0, 1200) }];
    const citations: Citation[] = [];
    for (const match of answer.matchAll(/\[Page\s+(\d+)\]/gi)) {
      const page = Number(match[1]);
      if (citations.some((citation) => citation.page === page)) continue;
      const chunk = source.find((item) => item.page === page) ?? chunks.find((item) => item.page === page);
      if (chunk) {
        citations.push({ page, snippet: truncate(chunk.text.replace(/\s+/g, " "), 240) });
      }
    }
    if (!citations.length) {
      for (const chunk of source.slice(0, 2)) {
        if (!citations.some((citation) => citation.page === chunk.page)) {
          citations.push({ page: chunk.page, snippet: truncate(chunk.text.replace(/\s+/g, " "), 240) });
        }
      }
    }
    return { answer, provider: "openai", citations: citations.slice(0, 4) };
  } catch {
    const answer = mockAnswer(question, text, fields);
    return { answer, provider: "mock", citations: mockCitations(answer, fields, text, pages, retrieved) };
  }
}
