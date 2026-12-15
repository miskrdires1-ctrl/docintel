import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { badRequest, notFound, requireApiUser, requireApiWriter } from "@/lib/api";
import { canAccessDocument } from "@/lib/auth";
import { deleteObject } from "@/lib/storage";
import { logActivity, logViewOnce } from "@/lib/audit";
import {
  parseCitations,
  parseFields,
  parseFieldsMeta,
  parseLineItems,
  serializeDoc,
  type FieldMeta,
} from "@/lib/types";
import { failStaleProcessing } from "@/lib/documents";
import { DOC_TYPES, type DocType } from "@/lib/constants";
import { aiConfigured, buildSummaryForFields } from "@/lib/ai";
import { loadTemplates, revalidateFields } from "@/lib/templates";

const detailInclude = {
  owner: { select: { name: true, email: true } },
  tags: { select: { id: true, name: true } },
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
} as const;

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;
  const { id } = await params;
  await failStaleProcessing();

  const doc = await prisma.document.findUnique({ where: { id }, include: detailInclude });
  if (!doc || !canAccessDocument(auth.user, doc)) return notFound("Document not found.");
  if (auth.user.role !== "demo") await logViewOnce(auth.user.id, doc.id);

  return NextResponse.json({
    document: serializeDoc(doc),
    fields: parseFields(doc.fieldsJson),
    questions: doc.questions.map((question) => ({
      id: question.id,
      question: question.question,
      answer: question.answer,
      provider: question.provider,
      citations: parseCitations(question.citationsJson),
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

const patchSchema = z
  .object({
    fields: z
      .record(z.string().min(1).max(60), z.string().max(1000))
      .optional(),
    reviewStatus: z.enum(["approved", "needs_review", "rejected"]).optional(),
    docType: z.enum(DOC_TYPES).optional(),
    tags: z
      .array(z.string().trim().min(1).max(30))
      .max(12)
      .optional(),
  })
  .refine(
    (data) =>
      data.fields !== undefined ||
      data.reviewStatus !== undefined ||
      data.docType !== undefined ||
      data.tags !== undefined,
    { message: "Nothing to update." }
  );

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiWriter();
  if (!auth.user) return auth.response;
  const { id } = await params;

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || !canAccessDocument(auth.user, doc)) return notFound("Document not found.");
  if (doc.status !== "ready") return badRequest("This document is not ready to edit yet.");

  const body = await request.json().catch(() => null);
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return badRequest(parsed.error.issues[0]?.message ?? "Invalid update.");
  }
  const input = parsed.data;

  const fields = parseFields(doc.fieldsJson);
  const fieldMeta: Record<string, FieldMeta> = { ...parseFieldsMeta(doc.fieldsMetaJson) };
  for (const key of Object.keys(fields)) {
    if (!fieldMeta[key]) fieldMeta[key] = { confidence: 0.8, source: "regex", verified: false };
  }

  const changedFields: string[] = [];
  if (input.fields) {
    for (const [rawKey, rawValue] of Object.entries(input.fields)) {
      const key = rawKey.trim();
      if (!/^[A-Za-z][A-Za-z0-9_ ]{0,40}$/.test(key)) {
        return badRequest(`Invalid field name "${key.slice(0, 40)}".`);
      }
      const value = rawValue.trim();
      if (!value) {
        if (fields[key] !== undefined) {
          delete fields[key];
          delete fieldMeta[key];
          changedFields.push(key);
        }
        continue;
      }
      if (fields[key] !== value) {
        fields[key] = value;
        fieldMeta[key] = { confidence: 1, source: "user", verified: true };
        changedFields.push(key);
      }
    }
    if (Object.keys(fields).length > 60) {
      return badRequest("A document can hold at most 60 fields.");
    }
  }

  const docType = input.docType ?? doc.docType;
  const templates = await loadTemplates();
  const revalidated = revalidateFields({
    docType,
    fields,
    fieldMeta,
    lineItems: parseLineItems(doc.lineItemsJson),
    templates,
  });

  const reviewStatus =
    input.reviewStatus ??
    (changedFields.length ? revalidated.reviewStatus : doc.reviewStatus);

  const normalizedTags = input.tags
    ? Array.from(new Set(input.tags.map((tag) => tag.trim().toLowerCase()).filter(Boolean)))
    : undefined;

  const summary =
    changedFields.length > 0 && !aiConfigured()
      ? buildSummaryForFields(docType as DocType, fields, doc.text)
      : doc.summary;

  const updated = await prisma.document.update({
    where: { id },
    data: {
      summary,
      fieldsJson: JSON.stringify(fields),
      fieldsMetaJson: JSON.stringify(fieldMeta),
      issuesJson: JSON.stringify(revalidated.issues),
      docType,
      reviewStatus,
      ...(normalizedTags !== undefined
        ? {
            tags: {
              set: [],
              connectOrCreate: normalizedTags.map((name) => ({
                where: { name },
                create: { name },
              })),
            },
          }
        : {}),
    },
    include: {
      owner: { select: { name: true, email: true } },
      tags: { select: { id: true, name: true } },
      _count: { select: { questions: true } },
    },
  });

  if (changedFields.length) {
    await logActivity({
      documentId: id,
      userId: auth.user.id,
      type: "edited",
      meta: { fields: changedFields.slice(0, 20), docType: docType ?? undefined },
    });
  }
  if (input.reviewStatus && input.reviewStatus !== doc.reviewStatus) {
    await logActivity({
      documentId: id,
      userId: auth.user.id,
      type: "reviewed",
      meta: { from: doc.reviewStatus, to: input.reviewStatus },
    });
  }

  return NextResponse.json({ document: serializeDoc(updated) });
}

export async function DELETE(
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
