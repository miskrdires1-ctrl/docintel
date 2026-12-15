import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { badRequest, notFound, requireApiUser } from "@/lib/api";
import { canAccessDocument } from "@/lib/auth";
import { buildCsv, buildJson, buildXlsx } from "@/lib/export";
import { logActivity } from "@/lib/audit";
import { sanitizeFilename } from "@/lib/utils";

const FORMATS = ["csv", "xlsx", "json"] as const;
type Format = (typeof FORMATS)[number];

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;
  const { id } = await params;

  const requested = new URL(request.url).searchParams.get("format")?.toLowerCase();
  const format: Format = (FORMATS as readonly string[]).includes(requested ?? "")
    ? (requested as Format)
    : "csv";

  const doc = await prisma.document.findUnique({
    where: { id },
    include: { owner: { select: { name: true } } },
  });
  if (!doc || !canAccessDocument(auth.user, doc)) return notFound("Document not found.");
  if (doc.status !== "ready") return badRequest("This document is not ready to export yet.");

  const base =
    (sanitizeFilename(doc.filename.replace(/\.[^.]+$/, "")) || "document") + "-extract";

  if (auth.user.role !== "demo") {
    await logActivity({
      documentId: doc.id,
      userId: auth.user.id,
      type: "exported",
      meta: { format },
    });
  }

  if (format === "json") {
    return new NextResponse(JSON.stringify(buildJson(doc, doc.owner?.name), null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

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

  const buffer = await buildXlsx([{ doc, ownerName: doc.owner?.name }]);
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
