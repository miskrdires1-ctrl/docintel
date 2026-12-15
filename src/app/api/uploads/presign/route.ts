import { NextResponse } from "next/server";
import crypto from "node:crypto";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { badRequest, requireApiWriter } from "@/lib/api";
import { presignPut, r2Config } from "@/lib/storage";
import { MAX_FILES, MAX_UPLOAD_BYTES, guessContentType } from "@/lib/upload";
import { sanitizeFilename } from "@/lib/utils";

const schema = z.object({
  filename: z.string().min(1).max(255),
  size: z.number().int().positive(),
});

export async function POST(request: Request) {
  const auth = await requireApiWriter();
  if (!auth.user) return auth.response;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Invalid upload request.");

  if (!r2Config()) {
    return NextResponse.json({ direct: false, maxBytes: MAX_UPLOAD_BYTES, maxFiles: MAX_FILES });
  }

  const { size } = parsed.data;
  const maxMb = Math.round(MAX_UPLOAD_BYTES / (1024 * 1024));
  if (size > MAX_UPLOAD_BYTES) return badRequest(`File exceeds the ${maxMb} MB limit.`);

  const filename = sanitizeFilename(parsed.data.filename);
  const contentType = guessContentType(filename);
  if (contentType === "application/octet-stream") {
    return badRequest("Only PDF, PNG, JPG, WEBP or TIFF files are supported.");
  }

  const id = crypto.randomUUID();
  const storageKey = `${id}/${filename}`;
  const uploadUrl = await presignPut(storageKey, contentType);
  if (!uploadUrl) {
    return NextResponse.json({ direct: false, maxBytes: MAX_UPLOAD_BYTES, maxFiles: MAX_FILES });
  }

  await prisma.document.create({
    data: {
      id,
      ownerId: auth.user.id,
      filename,
      mimeType: contentType,
      size,
      storageKey,
      status: "processing",
      stage: "uploading",
    },
  });

  return NextResponse.json({
    direct: true,
    documentId: id,
    uploadUrl,
    headers: { "Content-Type": contentType },
  });
}

export const runtime = "nodejs";
