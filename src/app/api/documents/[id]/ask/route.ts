import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { badRequest, notFound, requireApiUser } from "@/lib/api";
import { canAccessDocument } from "@/lib/auth";
import { answerQuestion } from "@/lib/ai";
import { parseFields } from "@/lib/types";
import { logActivity } from "@/lib/audit";

const askSchema = z.object({
  question: z.string().trim().min(2, "Ask a longer question.").max(500, "Keep questions under 500 characters."),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireApiUser();
  if (!auth.user) return auth.response;
  const { id } = await params;

  const doc = await prisma.document.findUnique({ where: { id } });
  if (!doc || !canAccessDocument(auth.user, doc)) return notFound("Document not found.");
  if (doc.status !== "ready") return badRequest("This document is not ready for questions yet.");
  if (!doc.text.trim()) return badRequest("No extracted text is available for this document.");

  const body = await request.json().catch(() => null);
  const parsed = askSchema.safeParse(body);
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid question.");

  const result = await answerQuestion(
    parsed.data.question,
    doc.text,
    parseFields(doc.fieldsJson),
    doc.pages
  );

  if (auth.user.role === "demo") {
    return NextResponse.json({
      question: {
        id: `demo-${crypto.randomUUID()}`,
        question: parsed.data.question,
        answer: result.answer,
        provider: result.provider,
        citations: result.citations,
        createdAt: new Date().toISOString(),
        userName: auth.user.name,
      },
    });
  }

  const saved = await prisma.question.create({
    data: {
      documentId: doc.id,
      userId: auth.user.id,
      question: parsed.data.question,
      answer: result.answer,
      provider: result.provider,
      citationsJson: JSON.stringify(result.citations),
    },
  });

  await logActivity({
    documentId: doc.id,
    userId: auth.user.id,
    type: "asked",
    meta: { question: parsed.data.question.slice(0, 160) },
  });

  return NextResponse.json({
    question: {
      id: saved.id,
      question: saved.question,
      answer: saved.answer,
      provider: saved.provider,
      citations: result.citations,
      createdAt: saved.createdAt.toISOString(),
      userName: auth.user.name,
    },
  });
}

export const runtime = "nodejs";

export const maxDuration = 60;
