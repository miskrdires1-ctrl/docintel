import crypto from "node:crypto";
import type { User } from "@prisma/client";
import { seesAllDocuments } from "./auth";
import { prisma } from "./db";

export const MAX_UPLOAD_BYTES = 50 * 1024 * 1024;
export const MAX_FILES = 20;

export function detectContentType(buffer: Buffer): string | null {
  if (buffer.length >= 5 && buffer.subarray(0, 5).toString("ascii") === "%PDF-") {
    return "application/pdf";
  }
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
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

export function guessContentType(filename: string): string {
  const ext = filename.toLowerCase().split(".").pop() ?? "";
  switch (ext) {
    case "pdf":
      return "application/pdf";
    case "png":
      return "image/png";
    case "jpg":
    case "jpeg":
      return "image/jpeg";
    case "webp":
      return "image/webp";
    case "tif":
    case "tiff":
      return "image/tiff";
    default:
      return "application/octet-stream";
  }
}

export function sha256(buffer: Buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

export async function findHashDuplicate(
  user: User,
  fileHash: string,
  excludeId: string
): Promise<string | null> {
  const duplicate = await prisma.document.findFirst({
    where: {
      ...(seesAllDocuments(user) ? {} : { ownerId: user.id }),
      fileHash,
      id: { not: excludeId },
      status: { not: "failed" },
    },
    orderBy: { createdAt: "asc" },
    select: { id: true },
  });
  return duplicate?.id ?? null;
}
