import type { Prisma, User } from "@prisma/client";
import { prisma } from "./db";
import { serializeDoc, toListItem, type DocListItem } from "./types";
import { seesAllDocuments } from "./auth";

const STALE_PROCESSING_MS = 5 * 60 * 1000;

export async function failStaleProcessing() {
  const cutoff = new Date(Date.now() - STALE_PROCESSING_MS);
  await prisma.document.updateMany({
    where: { status: "processing", updatedAt: { lt: cutoff } },
    data: { status: "failed", error: "Processing timed out. Try uploading again.", stage: null },
  });
}

export interface ListDocumentsOptions {
  limit?: number;
  status?: string | null;
  type?: string | null;
  q?: string | null;
  review?: string | null;
  tag?: string | null;
}

export async function listDocuments(
  user: User,
  options: ListDocumentsOptions = {}
): Promise<DocListItem[]> {
  await failStaleProcessing();
  const where: Prisma.DocumentWhereInput = seesAllDocuments(user) ? {} : { ownerId: user.id };

  if (options.status) where.status = options.status;
  if (options.type) where.docType = options.type;
  if (options.review) where.reviewStatus = options.review;
  if (options.tag) where.tags = { some: { name: options.tag } };
  const q = options.q?.trim();
  if (q) {
    where.OR = [
      { filename: { contains: q } },
      { summary: { contains: q } },
      { fieldsJson: { contains: q } },
    ];
  }

  const docs = await prisma.document.findMany({
    where,
    orderBy: { createdAt: "desc" },
    take: Math.min(options.limit ?? 100, 200),
    select: {
      id: true,
      ownerId: true,
      filename: true,
      mimeType: true,
      size: true,
      storageKey: true,
      status: true,
      error: true,
      summary: true,
      docType: true,
      fieldsJson: true,
      fieldsMetaJson: true,
      lineItemsJson: true,
      issuesJson: true,
      reviewStatus: true,
      fileHash: true,
      duplicateOfId: true,
      stage: true,
      pages: true,
      pagesTotal: true,
      pagesProcessed: true,
      truncated: true,
      createdAt: true,
      updatedAt: true,
      owner: { select: { name: true } },
      tags: { select: { id: true, name: true } },
      _count: { select: { questions: true } },
    },
  });

  return docs.map((row) => toListItem(serializeDoc({ ...row, text: "" })));
}
