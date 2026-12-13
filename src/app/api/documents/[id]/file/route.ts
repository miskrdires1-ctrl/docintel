import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { notFound, requireApiUser } from "@/lib/api";
import { canAccessDocument } from "@/lib/auth";
import { getObject } from "@/lib/storage";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;
  const { id } = await params;

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || !canAccessDocument(auth.user, doc)) return notFound("Document not found.");

  try {
    const buffer = await getObject(doc.storageKey);
    return new NextResponse(new Uint8Array(buffer), {
      headers: {
        "Content-Type": doc.mimeType,
        "Content-Length": String(buffer.length),
        "Content-Disposition": `inline; filename*=UTF-8''${encodeURIComponent(doc.filename)}`,
        "Cache-Control": "private, max-age=300",
      },
    });
  } catch {
    return notFound("File not found.");
  }
}

export const runtime = "nodejs";
