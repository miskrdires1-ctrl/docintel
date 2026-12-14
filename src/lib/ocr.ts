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

async function ocrPdf(buffer: Buffer, maxPages = 5) {
  const mod = (await import("pdf-to-img")) as unknown as {
    pdf: (input: Uint8Array, options?: { scale?: number }) => Promise<AsyncIterable<Buffer>>;
  };
  const doc = await mod.pdf(new Uint8Array(buffer), { scale: 2 });
  const chunks: string[] = [];
  let count = 0;
  for await (const page of doc) {
    chunks.push(await ocrImage(page));
    count += 1;
    if (count >= maxPages) break;
  }
  return { text: chunks.join("\n\n"), pages: count };
}

export interface ExtractedText {
  text: string;
  pages: number | null;
  method: "text" | "ocr";
}

export async function extractFromFile(buffer: Buffer, mimeType: string): Promise<ExtractedText> {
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
      return { text, pages, method: "text" };
    }

    try {
      const result = await ocrPdf(buffer);
      if (result.text.trim().length > text.trim().length) {
        text = result.text;
      }
      pages = pages ?? result.pages;
      return { text, pages, method: "ocr" };
    } catch (error) {
      if (!text.trim()) throw error;
      return { text, pages, method: "text" };
    }
  }

  const text = await ocrImage(buffer);
  return { text, pages: 1, method: "ocr" };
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
