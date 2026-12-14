import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { badRequest, notFound, requireApiUser } from "@/lib/api";
import { canAccessDocument } from "@/lib/auth";
import { deleteObject } from "@/lib/storage";
import { logActivity, logViewOnce } from "@/lib/audit";
import { serializeDoc, parseFields } from "@/lib/types";
import { failStaleProcessing } from "@/lib/documents";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;
  const { id } = await params;
  await failStaleProcessing();

  const doc = await prisma.document.findUnique({
    where: { id },
    include: {
      owner: { select: { name: true, email: true } },
      questions: {
        orderBy: { createdAt: "asc" },
        include: { user: { select: { name: true } } },
      },
      activities: {
        orderBy: { createdAt: "desc" },
        take: 60,
        include: { user: { select: { name: true } } },
      },
      _count: { select: { questions: true } },
    },
  });

  if (!doc || !canAccessDocument(auth.user, doc)) return notFound("Document not found.");
  await logViewOnce(auth.user.id, doc.id);

  return NextResponse.json({
    document: serializeDoc(doc),
    fields: parseFields(doc.fieldsJson),
    questions: doc.questions.map((question) => ({
      id: question.id,
      question: question.question,
      answer: question.answer,
      provider: question.provider,
      createdAt: question.createdAt.toISOString(),
      userName: question.user?.name ?? null,
    })),
    activities: doc.activities.map((activity) => ({
      id: activity.id,
      type: activity.type,
      meta: activity.meta,
      createdAt: activity.createdAt.toISOString(),
      userName: activity.user?.name ?? null,
    })),
  });
}

export async function DELETE(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;
  const { id } = await params;

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || !canAccessDocument(auth.user, doc)) return notFound("Document not found.");
  const staleBefore = Date.now() - 5 * 60 * 1000;
  if (doc.status === "processing" && doc.updatedAt.getTime() > staleBefore) {
    return badRequest("This document is still processing. Try again in a moment.");
  }

  await deleteObject(doc.storageKey);
  await prisma.document.delete({ where: { id } });
  await logActivity({
    userId: auth.user.id,
    type: "deleted",
    meta: { filename: doc.filename, id: doc.id },
  });

  return NextResponse.json({ ok: true });
}

export const runtime = "nodejs";
