import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/db";
import { badRequest, demoReadOnly, notFound, requireApiUser } from "@/lib/api";
import { canAccessDocument } from "@/lib/auth";
import { logActivity } from "@/lib/audit";

async function loadAccessibleDocument(id: string) {
  const auth = await requireApiUser();
  if (!auth.user) return { response: auth.response } as const;
  const doc = await prisma.document.findUnique({ where: { id }, select: { id: true, ownerId: true } });
  if (!doc || !canAccessDocument(auth.user, doc)) {
    return { response: notFound("Document not found.") } as const;
  }
  return { user: auth.user, doc } as const;
}

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const access = await loadAccessibleDocument(id);
  if (!access.user) return access.response;

  const comments = await prisma.comment.findMany({
    where: { documentId: access.doc.id },
    orderBy: { createdAt: "asc" },
    take: 200,
    include: { user: { select: { name: true } } },
  });

  return NextResponse.json({
    comments: comments.map((comment) => ({
      id: comment.id,
      body: comment.body,
      createdAt: comment.createdAt.toISOString(),
      userName: comment.user.name,
    })),
  });
}

const schema = z.object({
  body: z.string().trim().min(1, "Write a comment first.").max(2000, "Keep comments under 2000 characters."),
});

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const access = await loadAccessibleDocument(id);
  if (!access.user) return access.response;
  if (access.user.role === "demo") return demoReadOnly();

  const parsed = schema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return badRequest(parsed.error.issues[0]?.message ?? "Invalid comment.");

  const comment = await prisma.comment.create({
    data: { documentId: access.doc.id, userId: access.user.id, body: parsed.data.body },
    include: { user: { select: { name: true } } },
  });
  await logActivity({
    documentId: access.doc.id,
    userId: access.user.id,
    type: "commented",
    meta: { preview: parsed.data.body.slice(0, 140) },
  });

  return NextResponse.json(
    {
      comment: {
        id: comment.id,
        body: comment.body,
        createdAt: comment.createdAt.toISOString(),
        userName: comment.user.name,
      },
    },
    { status: 201 }
  );
}

export const runtime = "nodejs";
