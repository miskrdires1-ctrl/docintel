import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { badRequest, notFound, requireApiUser } from "@/lib/api";
import { canAccessDocument } from "@/lib/auth";
import { buildCsv, buildXlsx } from "@/lib/export";
import { logActivity } from "@/lib/audit";
import { sanitizeFilename } from "@/lib/utils";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;
  const { id } = await params;

  const format = new URL(request.url).searchParams.get("format") === "xlsx" ? "xlsx" : "csv";

  const doc = await prisma.document.findUnique({
    where: { id },
    include: { owner: { select: { name: true } } },
  });
  if (!doc || !canAccessDocument(auth.user, doc)) return notFound("Document not found.");
  if (doc.status !== "ready") return badRequest("This document is not ready to export yet.");

  const base =
    (sanitizeFilename(doc.filename.replace(/\.[^.]+$/, "")) || "document") + "-extract";

  await logActivity({
    documentId: doc.id,
    userId: auth.user.id,
    type: "exported",
    meta: { format },
  });

  if (format === "csv") {
    const csv = buildCsv(doc, doc.owner?.name);
    return new NextResponse(csv, {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const buffer = await buildXlsx(doc, doc.owner?.name);
  return new NextResponse(new Uint8Array(buffer), {
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${base}.xlsx"`,
      "Cache-Control": "private, no-store",
    },
  });
}

export const runtime = "nodejs";
