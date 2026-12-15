import { after } from "next/server";
import { prisma } from "./db";
import { getObject } from "./storage";
import { cleanText, extractFromFile } from "./ocr";
import { analyzeDocument } from "./ai";
import { loadTemplates } from "./templates";
import { parseMoney } from "./validation";
import { parseFields } from "./types";
import { logActivity } from "./audit";
import { fireWebhook } from "./webhook";
import { toMessage } from "./utils";

type Job = () => Promise<void>;

const globalForQueue = globalThis as unknown as {
  __docintelQueue?: { jobs: Job[]; active: number };
};

function queueState() {
  if (!globalForQueue.__docintelQueue) {
    globalForQueue.__docintelQueue = { jobs: [], active: 0 };
  }
  return globalForQueue.__docintelQueue;
}

export function enqueue(job: Job) {
  queueState().jobs.push(job);
  void drain();
}

async function drain(): Promise<void> {
  const state = queueState();
  if (state.active >= 1) return;
  const job = state.jobs.shift();
  if (!job) return;
  state.active += 1;
  try {
    await job();
  } catch (error) {
    console.error("[queue] job failed:", error);
  } finally {
    state.active -= 1;
    void drain();
  }
}

async function findFieldDuplicate(
  doc: { id: string; ownerId: string },
  fields: Record<string, string>
): Promise<string | null> {
  const invoiceNumber = fields.invoiceNumber?.trim();
  const vendor = fields.vendor?.trim().toLowerCase();
  const total = parseMoney(fields.total);
  if (!invoiceNumber || !vendor || total == null) return null;

  const candidates = await prisma.document.findMany({
    where: {
      id: { not: doc.id },
      ownerId: doc.ownerId,
      status: "ready",
      fieldsJson: { contains: invoiceNumber },
    },
    orderBy: { createdAt: "asc" },
    take: 50,
    select: { id: true, fieldsJson: true },
  });

  for (const candidate of candidates) {
    const other = parseFields(candidate.fieldsJson);
    const otherTotal = parseMoney(other.total);
    if (
      other.vendor?.trim().toLowerCase() === vendor &&
      other.invoiceNumber?.trim().toLowerCase() === invoiceNumber.toLowerCase() &&
      otherTotal != null &&
      Math.abs(otherTotal - total) < 0.005
    ) {
      return candidate.id;
    }
  }
  return null;
}

export async function processDocument(documentId: string) {
  const doc = await prisma.document.findUnique({ where: { id: documentId } });
  if (!doc) return;

  try {
    await prisma.document.update({
      where: { id: documentId },
      data: { stage: "extracting", error: null, pagesProcessed: 0, pagesTotal: null, truncated: false },
    });

    const buffer = await getObject(doc.storageKey);
    const extracted = await extractFromFile(buffer, doc.mimeType, {
      maxOcrPages: Number(process.env.OCR_MAX_PAGES) || 5,
      onStage: async (stage, info) => {
        await prisma.document
          .update({
            where: { id: documentId },
            data: { stage, ...(info?.pagesTotal ? { pagesTotal: info.pagesTotal } : {}) },
          })
          .catch(() => undefined);
      },
      onPage: async (processed, total) => {
        await prisma.document
          .update({
            where: { id: documentId },
            data: { stage: "ocr", pagesProcessed: processed, ...(total ? { pagesTotal: total } : {}) },
          })
          .catch(() => undefined);
      },
    });

    const text = cleanText(extracted.text);
    if (!text) {
      throw new Error("No readable text was found. The file may be empty or unsupported.");
    }

    await prisma.document.update({ where: { id: documentId }, data: { stage: "analyzing" } });
    const templates = await loadTemplates();
    const analysis = await analyzeDocument(text, doc.filename, templates);
    const duplicateOfId = await findFieldDuplicate(doc, analysis.fields);
    const pagesTotal = extracted.pagesTotal ?? extracted.pages;

    await prisma.$transaction([
      prisma.document.update({
        where: { id: documentId },
        data: {
          status: "ready",
          text,
          summary: analysis.summary,
          docType: analysis.docType,
          fieldsJson: JSON.stringify(analysis.fields),
          fieldsMetaJson: JSON.stringify(analysis.fieldMeta),
          lineItemsJson: JSON.stringify(analysis.lineItems),
          issuesJson: JSON.stringify(analysis.issues),
          reviewStatus: analysis.reviewStatus,
          pages: extracted.pages,
          pagesTotal,
          pagesProcessed: extracted.pages,
          truncated: extracted.truncated,
          stage: null,
          error: null,
          duplicateOfId,
        },
      }),
      prisma.activity.create({
        data: {
          documentId,
          type: "processed",
          meta: JSON.stringify({
            method: extracted.method,
            provider: analysis.provider,
            pages: extracted.pages,
            reviewStatus: analysis.reviewStatus,
            issues: analysis.issues.length,
          }),
        },
      }),
    ]);

    await fireWebhook("document.processed", {
      documentId,
      filename: doc.filename,
      ownerId: doc.ownerId,
      docType: analysis.docType,
      reviewStatus: analysis.reviewStatus,
      provider: analysis.provider,
      pages: extracted.pages,
      truncated: extracted.truncated,
      fields: analysis.fields,
      issues: analysis.issues,
    });
  } catch (error) {
    const message = toMessage(error);
    await prisma.document
      .update({
        where: { id: documentId },
        data: { status: "failed", error: message.slice(0, 500), stage: null },
      })
      .catch(() => undefined);
    await logActivity({ documentId, type: "failed", meta: { error: message.slice(0, 300) } });
    await fireWebhook("document.failed", {
      documentId,
      filename: doc.filename,
      ownerId: doc.ownerId,
      error: message.slice(0, 300),
    });
  }
}

export function enqueueProcessing(documentId: string) {
  enqueue(() => processDocument(documentId));
}

export function scheduleProcessing(documentId: string) {
  if (process.env.VERCEL) {
    after(() => processDocument(documentId));
  } else {
    enqueueProcessing(documentId);
  }
}
