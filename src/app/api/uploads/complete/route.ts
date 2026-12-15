import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { badRequest, notFound, requireApiWriter } from "@/lib/api";
import { deleteObject, getObject } from "@/lib/storage";
import { scheduleProcessing } from "@/lib/process";
import { logActivity } from "@/lib/audit";
import { serializeDoc, toListItem } from "@/lib/types";
import {
  MAX_UPLOAD_BYTES,
  detectContentType,
  findHashDuplicate,
  sha256,
} from "@/lib/upload";

const schema = z.object({ documentId: z.string().min(1) });

export async function POST(request: Request) {
  const auth = await requireApiWriter();
  if (!auth.user) return auth.response;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid upload completion request.");

  const doc = await prisma.document.findUnique({ where: { id: parsed.data.documentId } });
  if (!doc || doc.ownerId !== auth.user.id) return notFound("Upload not found.");

  const include = {
    owner: { select: { name: true } },
    _count: { select: { questions: true } },
  } as const;

  if (doc.stage !== "uploading") {
    const fresh = await prisma.document.findUnique({ where: { id: doc.id }, include });
    return NextResponse.json({ document: toListItem(serializeDoc(fresh ?? doc)) });
  }

  let buffer: Buffer;
  try {
    buffer = await getObject(doc.storageKey);
  } catch {
    return badRequest("The uploaded file was not found in storage. Try uploading again.");
  }

  const cleanup = async () => {
    await deleteObject(doc.storageKey).catch(() => undefined);
    await prisma.document.delete({ where: { id: doc.id } }).catch(() => undefined);
  };

  if (!buffer.length) {
    await cleanup();
    return badRequest("The uploaded file is empty.");
  }
  if (buffer.length > MAX_UPLOAD_BYTES) {
    await cleanup();
    return badRequest("File exceeds the 50 MB limit.");
  }
  const contentType = detectContentType(buffer);
  if (!contentType) {
    await cleanup();
    return badRequest("Only PDF, PNG, JPG, WEBP or TIFF files are supported.");
  }

  const fileHash = sha256(buffer);
  const duplicateOfId = await findHashDuplicate(auth.user, fileHash, doc.id);

  const updated = await prisma.document.update({
    where: { id: doc.id },
    data: { mimeType: contentType, size: buffer.length, fileHash, duplicateOfId, stage: null },
    include,
  });

  await logActivity({
    documentId: doc.id,
    userId: auth.user.id,
    type: "uploaded",
    meta: { filename: doc.filename, size: buffer.length, direct: true },
  });

  scheduleProcessing(doc.id);
  return NextResponse.json({ document: toListItem(serializeDoc(updated)) }, { status: 201 });
}

export const runtime = "nodejs";
export const maxDuration = 120;
