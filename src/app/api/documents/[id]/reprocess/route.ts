import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { badRequest, notFound, requireApiWriter } from "@/lib/api";
import { canAccessDocument } from "@/lib/auth";
import { failStaleProcessing } from "@/lib/documents";
import { scheduleProcessing } from "@/lib/process";
import { logActivity } from "@/lib/audit";

export async function POST(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiWriter();
  if (!auth.user) return auth.response;
  const { id } = await params;

  await failStaleProcessing();
  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || !canAccessDocument(auth.user, doc)) return notFound("Document not found.");
  if (doc.status === "processing") {
    return badRequest("This document is already processing.");
  }

  await prisma.document.update({
    where: { id },
    data: {
      status: "processing",
      error: null,
      stage: "queued",
      pagesProcessed: 0,
      pagesTotal: null,
      truncated: false,
      duplicateOfId: null,
    },
  });
  await logActivity({ documentId: id, userId: auth.user.id, type: "reprocessed" });
  scheduleProcessing(id);

  return NextResponse.json({ ok: true, status: "processing" });
}

export const runtime = "nodejs";
export const maxDuration = 120;
