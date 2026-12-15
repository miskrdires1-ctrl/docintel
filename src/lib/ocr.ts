import fs from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { createWorker } from "tesseract.js";
import type { Worker } from "tesseract.js";
import { extractText, getDocumentProxy } from "unpdf";

const globalForOcr = globalThis as unknown as { __docintelWorker?: Promise<Worker> };

async function getWorker(): Promise<Worker> {
  if (!globalForOcr.__docintelWorker) {
    // Serverless runtimes (Vercel) only allow writes under the OS temp dir, so the
    // language data is bundled with the function instead of downloaded per cold start.
    const onVercel = Boolean(process.env.VERCEL);
    const cachePath = onVercel
      ? path.join(os.tmpdir(), "tessdata")
      : path.join(process.cwd(), "data", "tessdata");
    await fs.mkdir(cachePath, { recursive: true });
    globalForOcr.__docintelWorker = createWorker("eng", 1, {
      cachePath,
      gzip: true,
      ...(onVercel ? { langPath: path.join(process.cwd(), "assets", "tessdata") } : {}),
    }).catch((error) => {
        globalForOcr.__docintelWorker = undefined;
        throw error;
      }
    );
  }
  return globalForOcr.__docintelWorker;
}

export async function ocrImage(image: Uint8Array): Promise<string> {
  const worker = await getWorker();
  const { data } = await worker.recognize(Buffer.from(image));
  return data.text;
}

export async function extractPdfText(buffer: Buffer) {
  const pdf = await getDocumentProxy(new Uint8Array(buffer));
  const result = await extractText(pdf, { mergePages: true });
  const text = Array.isArray(result.text) ? result.text.join("\n\n") : result.text;
  return { text, pages: result.totalPages };
}

export interface ExtractOptions {
  maxOcrPages?: number;
  onStage?: (stage: string, info?: { pagesTotal?: number | null }) => void | Promise<void>;
  onPage?: (processed: number, total: number | null) => void | Promise<void>;
}

async function ocrPdf(
  buffer: Buffer,
  maxPages: number,
  totalHint: number | null,
  onPage?: ExtractOptions["onPage"]
) {
  const mod = (await import("pdf-to-img")) as unknown as {
    pdf: (input: Uint8Array, options?: { scale?: number }) => Promise<AsyncIterable<Buffer>>;
  };
  const doc = await mod.pdf(new Uint8Array(buffer), { scale: 2 });
  const chunks: string[] = [];
  let count = 0;
  let truncated = false;
  const iterator = (doc as AsyncIterable<Buffer>)[Symbol.asyncIterator]();
  for (;;) {
    const next = await iterator.next();
    if (next.done) break;
    if (count >= maxPages) {
      truncated = true;
      break;
    }
    chunks.push(await ocrImage(next.value));
    count += 1;
    await onPage?.(count, totalHint);
  }
  return { text: chunks.join("\n\n"), pages: count, truncated };
}

export interface ExtractedText {
  text: string;
  pages: number | null;
  pagesTotal: number | null;
  truncated: boolean;
  method: "text" | "ocr";
}

export async function extractFromFile(
  buffer: Buffer,
  mimeType: string,
  options: ExtractOptions = {}
): Promise<ExtractedText> {
  const maxOcrPages = Math.max(1, options.maxOcrPages ?? 5);

  if (mimeType === "application/pdf") {
    let text = "";
    let pages: number | null = null;
    try {
      const result = await extractPdfText(buffer);
      text = result.text;
      pages = result.pages;
    } catch {
      // Scanned or encrypted PDFs may not expose a text layer.
    }

    if (text.trim().length >= 60) {
      return { text, pages, pagesTotal: pages, truncated: false, method: "text" };
    }

    try {
      await options.onStage?.("ocr", { pagesTotal: pages });
      const result = await ocrPdf(buffer, maxOcrPages, pages, options.onPage);
      if (result.text.trim().length > text.trim().length) {
        text = result.text;
      }
      return {
        text,
        pages: result.pages,
        pagesTotal: pages ?? result.pages,
        truncated: result.truncated,
        method: "ocr",
      };
    } catch (error) {
      if (!text.trim()) throw error;
      return { text, pages, pagesTotal: pages, truncated: false, method: "text" };
    }
  }

  await options.onStage?.("ocr", { pagesTotal: 1 });
  const text = await ocrImage(buffer);
  await options.onPage?.(1, 1);
  return { text, pages: 1, pagesTotal: 1, truncated: false, method: "ocr" };
}

export function cleanText(text: string) {
  return text
    .replace(/\r\n/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim()
    .slice(0, 250000);
}
