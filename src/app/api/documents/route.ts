import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { prisma } from "@/lib/db";
import { requireApiUser, badRequest } from "@/lib/api";
import { putObject } from "@/lib/storage";
import { enqueueProcessing, processDocument } from "@/lib/process";
import { logActivity } from "@/lib/audit";
import { sanitizeFilename } from "@/lib/utils";
import { serializeDoc, toListItem } from "@/lib/types";
import { listDocuments } from "@/lib/documents";

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const MAX_FILES = 10;

function detectContentType(buffer: Buffer): string | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  if (buffer.length >= 8 && buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47) {
    return "image/png";
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return "image/jpeg";
  }
  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString("ascii") === "RIFF" &&
    buffer.subarray(8, 12).toString("ascii") === "WEBP"
  ) {
    return "image/webp";
  }
  if (
    buffer.length >= 4 &&
    ((buffer[0] === 0x49 && buffer[1] === 0x49 && buffer[2] === 0x2a) ||
      (buffer[0] === 0x4d && buffer[1] === 0x4d && buffer[3] === 0x2a))
  ) {
    return "image/tiff";
  }
  return null;
}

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
  const auth = await requireApiUser();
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

  for (const file of entries) {
    if (file.size > MAX_FILE_SIZE) {
      errors.push(`${file.name}: file exceeds the 20 MB limit.`);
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

    try {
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
        },
        include: { owner: { select: { name: true } }, _count: { select: { questions: true } } },
      });
      await logActivity({
        documentId: id,
        userId: user.id,
        type: "uploaded",
        meta: { filename, size: buffer.length },
      });
      if (process.env.VERCEL) {
        // Serverless functions freeze after the response, so process inline.
        await processDocument(id);
        const fresh = await prisma.document.findUnique({
          where: { id },
          include: { owner: { select: { name: true } }, _count: { select: { questions: true } } },
        });
        created.push(toListItem(serializeDoc(fresh ?? doc)));
      } else {
        enqueueProcessing(id);
        created.push(toListItem(serializeDoc(doc)));
      }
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
