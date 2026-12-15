import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { seesAllDocuments } from "@/lib/auth";
import { badRequest, notFound, requireApiUser } from "@/lib/api";
import { buildJson, buildMultiCsv, buildXlsx } from "@/lib/export";
import { logActivity } from "@/lib/audit";

const schema = z.object({
  ids: z.array(z.string().min(1)).min(1).max(200),
  format: z.enum(["csv", "xlsx", "json"]),
});

export async function POST(request: Request) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest("Choose at least one document and an export format.");

  const docs = await prisma.document.findMany({
    where: {
      id: { in: parsed.data.ids },
      status: "ready",
      ...(seesAllDocuments(auth.user) ? {} : { ownerId: auth.user.id }),
    },
    orderBy: { createdAt: "desc" },
    include: { owner: { select: { name: true } } },
  });
  if (!docs.length) return notFound("No ready documents found for export.");

  const format = parsed.data.format;
  const entries = docs.map((doc) => ({ doc, ownerName: doc.owner?.name }));
  const stamp = new Date().toISOString().slice(0, 10);
  const base = `docintel-export-${stamp}`;

  if (auth.user.role !== "demo") {
    for (const doc of docs) {
      await logActivity({
        documentId: doc.id,
        userId: auth.user.id,
        type: "exported",
        meta: { format, bulk: docs.length > 1 },
      });
    }
  }

  if (format === "json") {
    const payload = docs.length === 1 ? buildJson(docs[0], docs[0].owner?.name) : entries.map((entry) => buildJson(entry.doc, entry.ownerName));
    return new NextResponse(JSON.stringify(payload, null, 2), {
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.json"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  if (format === "csv") {
    return new NextResponse(buildMultiCsv(entries), {
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": `attachment; filename="${base}.csv"`,
        "Cache-Control": "private, no-store",
      },
    });
  }

  const buffer = await buildXlsx(entries, { includeText: docs.length === 1 });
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
