import { DOC_TYPES, type DocType } from "./constants";
import { buildMockSummary, classifyDocument, extractFields, mockAnswer } from "./extract";

export interface AnalysisResult {
  summary: string;
  docType: DocType;
  fields: Record<string, string>;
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

function parseJson(raw: string): Record<string, unknown> {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```\s*$/, "");
  return JSON.parse(cleaned);
}

export async function analyzeDocument(text: string, filename: string): Promise<AnalysisResult> {
  const fields = extractFields(text);
  const docType = classifyDocument(text, filename);
  if (fields.partyA && fields.partyB) delete fields.vendor;
  if (docType !== "contract") delete fields.fee;
  const mockSummary = buildMockSummary(docType, fields, text);

  if (!aiConfigured()) {
    return { summary: mockSummary, docType, fields, provider: "mock" };
  }

  try {
    const raw = await chat(
      [
        {
          role: "system",
          content:
            "You are a document analyst. Given document text, respond with strict JSON and nothing else: " +
            '{"docType": one of "invoice" | "contract" | "receipt" | "statement" | "report" | "other", ' +
            '"summary": "2-3 sentence summary of what the document is and its key facts", ' +
            '"fields": {"key": "value"}}. ' +
            "Include fields only when the value appears in the text. Suggested keys: invoiceNumber, date, dueDate, total, currency, vendor, customer, parties, effectiveDate, term, paymentTerms, email, phone, address. Keep values short.",
        },
        { role: "user", content: `Filename: ${filename}\n\nDocument text:\n${text.slice(0, 14000)}` },
      ],
      true
    );

    const parsed = parseJson(raw);
    const candidateType = typeof parsed.docType === "string" ? parsed.docType.toLowerCase() : "";
    const llmType = (DOC_TYPES as readonly string[]).includes(candidateType)
      ? (candidateType as DocType)
      : docType;

    const llmFields: Record<string, string> = {};
    if (parsed.fields && typeof parsed.fields === "object" && !Array.isArray(parsed.fields)) {
      for (const [key, value] of Object.entries(parsed.fields as Record<string, unknown>)) {
        if (typeof value === "string" && value.trim()) llmFields[key] = value.trim();
      }
    }

    const merged = { ...fields, ...llmFields };
    const summary =
      typeof parsed.summary === "string" && parsed.summary.trim().length > 20
        ? parsed.summary.trim().slice(0, 900)
        : llmType === docType
          ? mockSummary
          : buildMockSummary(llmType, merged, text);

    return { summary, docType: llmType, fields: merged, provider: "openai" };
  } catch {
    return { summary: mockSummary, docType, fields, provider: "mock" };
  }
}

export async function answerQuestion(
  question: string,
  text: string,
  fields: Record<string, string>
): Promise<{ answer: string; provider: string }> {
  if (!aiConfigured()) {
    return { answer: mockAnswer(question, text, fields), provider: "mock" };
  }

  try {
    const raw = await chat([
      {
        role: "system",
        content:
          "You answer questions about a single document. Use only facts contained in the provided document text. " +
          "Be concise: 1-3 sentences, plain text, no markdown. If the answer is not in the document, say you could not find it.",
      },
      {
        role: "user",
        content: `Extracted fields (may help):\n${JSON.stringify(fields)}\n\nDocument text:\n${text.slice(0, 12000)}\n\nQuestion: ${question}`,
      },
    ]);
    const answer = raw.trim().slice(0, 1500);
    if (!answer) throw new Error("Empty LLM response");
    return { answer, provider: "openai" };
  } catch {
    return { answer: mockAnswer(question, text, fields), provider: "mock" };
  }
}
