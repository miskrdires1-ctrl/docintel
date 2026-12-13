import { prisma } from "./db";
import { getObject } from "./storage";
import { cleanText, extractFromFile } from "./ocr";
import { analyzeDocument } from "./ai";
import { logActivity } from "./audit";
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

export async function processDocument(documentId: string) {
  const doc = await prisma.document.findUnique({ where: { id: documentId } });
  if (!doc) return;

  try {
    const buffer = await getObject(doc.storageKey);
    const extracted = await extractFromFile(buffer, doc.mimeType);
    const text = cleanText(extracted.text);
    if (!text) {
      throw new Error("No readable text was found. The file may be empty or unsupported.");
    }

    const analysis = await analyzeDocument(text, doc.filename);

    await prisma.$transaction([
      prisma.document.update({
        where: { id: documentId },
        data: {
          status: "ready",
          text,
          summary: analysis.summary,
          docType: analysis.docType,
          fieldsJson: JSON.stringify(analysis.fields),
          pages: extracted.pages,
          error: null,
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
          }),
        },
      }),
    ]);
  } catch (error) {
    const message = toMessage(error);
    await prisma.document
      .update({ where: { id: documentId }, data: { status: "failed", error: message.slice(0, 500) } })
      .catch(() => undefined);
    await logActivity({ documentId, type: "failed", meta: { error: message.slice(0, 300) } });
  }
}

export function enqueueProcessing(documentId: string) {
  enqueue(() => processDocument(documentId));
}
