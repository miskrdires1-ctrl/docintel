import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { badRequest, requireApiUser, requireApiWriter } from "@/lib/api";
import { putObject } from "@/lib/storage";
import { scheduleProcessing } from "@/lib/process";
import { logActivity } from "@/lib/audit";
import { sanitizeFilename } from "@/lib/utils";
import { serializeDoc, toListItem } from "@/lib/types";
import { listDocuments } from "@/lib/documents";
import {
  MAX_FILES,
  MAX_UPLOAD_BYTES,
  detectContentType,
  findHashDuplicate,
  sha256,
} from "@/lib/upload";

export async function GET(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;

  const url = new URL(request.url);
  const items = await listDocuments(auth.user, {
    status: url.searchParams.get("status"),
    type: url.searchParams.get("type"),
    q: url.searchParams.get("q"),
    limit: Number(url.searchParams.get("limit")) || 100,
  });

  return NextResponse.json(items);
}

export async function POST(request: Request) {
  const auth = await requireApiWriter();
  if (!auth.user) return auth.response;
  const user = auth.user;

  const form = await request.formData().catch(() => null);
  if (!form) return badRequest("Invalid upload request.");

  const entries = [...form.getAll("files"), ...form.getAll("file")].filter(
    (entry): entry is File => entry instanceof File && entry.size > 0
  );

  if (!entries.length) return badRequest("Choose at least one PDF or image to upload.");
  if (entries.length > MAX_FILES) {
    return badRequest(`Upload up to ${MAX_FILES} files at a time.`);
  }

  const created = [];
  const errors: string[] = [];
  const maxMb = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));

  for (const file of entries) {
    if (file.size > MAX_UPLOAD_BYTES) {
      errors.push(`${file.name}: file exceeds the ${maxMb} MB limit.`);
      continue;
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const contentType = detectContentType(buffer);
    if (!contentType) {
      errors.push(`${file.name}: only PDF, PNG, JPG, WEBP or TIFF files are supported.`);
      continue;
    }

    const id = crypto.randomUUID();
    const filename = sanitizeFilename(file.name);
    const storageKey = `${id}/${filename}`;
    const fileHash = sha256(buffer);

    try {
      const duplicateOfId = await findHashDuplicate(user, fileHash, id);
      await putObject(storageKey, buffer, contentType);
      const doc = await prisma.document.create({
        data: {
          id,
          ownerId: user.id,
          filename,
          mimeType: contentType,
          size: buffer.length,
          storageKey,
          status: "processing",
          fileHash,
          duplicateOfId,
        },
        include: { owner: { select: { name: true } }, _count: { select: { questions: true } } },
      });
      await logActivity({
        documentId: id,
        userId: user.id,
        type: "uploaded",
        meta: { filename, size: buffer.length },
      });
      scheduleProcessing(id);
      created.push(toListItem(serializeDoc(doc)));
    } catch {
      errors.push(`${file.name}: upload failed.`);
    }
  }

  if (!created.length) {
    return NextResponse.json({ error: errors.join(" ") || "Upload failed." }, { status: 400 });
  }

  return NextResponse.json({ documents: created, errors }, { status: 201 });
}

export const runtime = "nodejs";
export const maxDuration = 120;
